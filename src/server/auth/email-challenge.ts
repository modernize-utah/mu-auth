import { createHmac, randomBytes, randomInt } from "node:crypto";
import { isPlaceholderEmail } from "@/lib/identity";
import { EMAIL_COOLDOWN, EMAIL_HOURLY, takeAttempt, type AttemptStore } from "@/server/auth/attempts";
import { emailCodeSignInAllowed, restrictedChildMustUseChildSignIn } from "@/server/auth/child-accounts";
import { HttpError } from "@/server/http/errors";
import { safeEqual, sha256 } from "@/server/oauth/hash";

export const CHALLENGE_PURPOSES = ["sign-in", "sign-up", "reset", "verify"] as const;
export type ChallengePurpose = (typeof CHALLENGE_PURPOSES)[number];

const TTL_MS = 10 * 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const SUBJECTS: Record<ChallengePurpose, string> = {
  "sign-in": "Your sign-in code",
  "sign-up": "Your verification code",
  reset: "Your password reset code",
  verify: "Your verification code",
};

export type ChallengeStore = {
  create(id: string, value: string, expiresAt: Date): Promise<void>;
  read(id: string): Promise<string | null>;
  swap(id: string, previous: string, next: string): Promise<boolean>;
  remove(id: string, previous?: string): Promise<boolean>;
};

export type ChallengeAccount = {
  id: string;
  email: string;
  emailVerified: boolean;
  parentUserId: string | null;
  allowOauth: boolean;
  factorOtp: boolean;
  factorEmailPassword: boolean;
};

export type Challenge = {
  email: string;
  purpose: ChallengePurpose;
  name: string;
  appName: string;
  browserHash: string;
  codeHash: string;
  linkHash: string | null;
  match: number;
  choices: number[];
  attempts: number;
  /** False when no email was sent, so the response looks the same either way. */
  deliverable: boolean;
  status: "pending" | "approved" | "proven";
};

export type ChallengeHandle = { id: string; raw: string; challenge: Challenge };

const expired = () => new HttpError("That code expired. Ask for a new one.", 400, "CHALLENGE_EXPIRED");
const rejected = () => new HttpError("That code was not accepted.", 400, "INVALID_CODE");

export function normalizeChallengeEmail(value: string) {
  const email = value.trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 320 || isPlaceholderEmail(email)) {
    throw new HttpError("Enter a valid email address.", 400, "INVALID_EMAIL");
  }
  return email;
}

/** Applies the account's restrictions. Returns whether an email should be sent. */
export function challengeAllowed(purpose: ChallengePurpose, account: ChallengeAccount | null): boolean {
  if (!account) {
    return purpose === "sign-in" || purpose === "sign-up";
  }
  if (purpose === "sign-in") {
    if (!emailCodeSignInAllowed(account)) {
      throw new HttpError("This account does not use an email code.", 403, "FACTOR_DISABLED");
    }
    return true;
  }
  if (purpose === "sign-up") {
    throw new HttpError("An account with that email already exists. Sign in instead.", 409, "EMAIL_TAKEN");
  }
  if (purpose === "reset") {
    if (restrictedChildMustUseChildSignIn(account)) {
      throw new HttpError("Ask your parent to reset your password.", 403, "CHILD_RESET_FORBIDDEN");
    }
    return account.factorEmailPassword;
  }
  return !account.emailVerified;
}

export type ProofMethod = "password" | "authenticator";
export type OwnershipDecision =
  | { kind: "admit" }
  | { kind: "prove"; methods: ProofMethod[]; canDiscard: boolean };

/** Decides what happens to credentials created before the email was verified. */
export function ownershipDecision(
  account: Pick<ChallengeAccount, "emailVerified" | "parentUserId">,
  held: { password: boolean; authenticator: boolean; other: boolean },
): OwnershipDecision {
  if (account.emailVerified || !(held.password || held.authenticator || held.other)) {
    return { kind: "admit" };
  }
  const methods: ProofMethod[] = [];
  if (held.password) methods.push("password");
  if (held.authenticator) methods.push("authenticator");
  return { kind: "prove", methods, canDiscard: !account.parentUserId };
}

function matchChoices(match: number) {
  const choices = new Set([match]);
  while (choices.size < 3) {
    choices.add(randomInt(10, 100));
  }
  return [...choices].sort((a, b) => a - b);
}

export function createChallengeService(deps: {
  store: ChallengeStore;
  attempts: AttemptStore;
  secret: string;
  baseUrl: string;
  findAccount: (email: string) => Promise<ChallengeAccount | null>;
  sendEmail: (message: { to: string; subject: string; text: string }) => Promise<void>;
}) {
  const hashCode = (id: string, code: string) => createHmac("sha256", deps.secret).update(`${id}:${code}`).digest("hex");

  async function load(id: string): Promise<ChallengeHandle> {
    const raw = id.startsWith("email-challenge-") ? await deps.store.read(id) : null;
    if (!raw) {
      throw expired();
    }
    return { id, raw, challenge: JSON.parse(raw) as Challenge };
  }

  async function loadForBrowser(cookie: string | null | undefined) {
    const [id = "", browser = ""] = (cookie ?? "").split(".");
    const handle = await load(id);
    if (!safeEqual(handle.challenge.browserHash, sha256(browser))) {
      throw expired();
    }
    return handle;
  }

  async function update(handle: ChallengeHandle, change: Partial<Challenge>): Promise<ChallengeHandle> {
    const challenge = { ...handle.challenge, ...change };
    const raw = JSON.stringify(challenge);
    if (!(await deps.store.swap(handle.id, handle.raw, raw))) {
      throw new HttpError("That request is already being handled. Try again.", 409, "CHALLENGE_BUSY");
    }
    return { id: handle.id, raw, challenge };
  }

  async function loadLink(token: string) {
    const [id = "", link = ""] = token.split(".");
    const handle = await load(id);
    const { linkHash, status } = handle.challenge;
    if (!linkHash || status !== "pending" || !safeEqual(linkHash, sha256(link))) {
      throw expired();
    }
    return handle;
  }

  return {
    async start(input: { email: string; purpose: ChallengePurpose; name?: string; appName: string }) {
      const email = normalizeChallengeEmail(input.email);
      const deliverable = challengeAllowed(input.purpose, await deps.findAccount(email));
      await takeAttempt(deps.attempts, `email-cooldown:${input.purpose}:${email}`, EMAIL_COOLDOWN);
      await takeAttempt(deps.attempts, `email-hourly:${email}`, EMAIL_HOURLY);

      const id = `email-challenge-${randomBytes(16).toString("base64url")}`;
      const browser = randomBytes(24).toString("base64url");
      const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
      const link = input.purpose === "sign-in" ? randomBytes(24).toString("base64url") : null;
      const match = randomInt(10, 100);
      const challenge: Challenge = {
        email,
        purpose: input.purpose,
        name: (input.name ?? "").trim().slice(0, 80),
        appName: input.appName,
        browserHash: sha256(browser),
        codeHash: hashCode(id, code),
        linkHash: link ? sha256(link) : null,
        match,
        choices: matchChoices(match),
        attempts: 0,
        deliverable,
        status: "pending",
      };
      await deps.store.create(id, JSON.stringify(challenge), new Date(Date.now() + TTL_MS));
      if (deliverable) {
        const linkText = link
          ? `\n\nOr open this link and choose the number shown on your sign-in screen:\n${deps.baseUrl}/auth/approve-email?token=${id}.${link}\n\nIf you did not ask to sign in to ${input.appName}, ignore this email.`
          : "";
        await deps.sendEmail({
          to: email,
          subject: SUBJECTS[input.purpose],
          text: `Your code is ${code}. It expires in 10 minutes.${linkText}`,
        });
      }
      return { cookie: `${id}.${browser}`, match: link ? match : null, cooldown: EMAIL_COOLDOWN.windowMs / 1000 };
    },

    /** Checks a typed code and marks the challenge proven. */
    async prove(cookie: string | null | undefined, purpose: ChallengePurpose, code: string) {
      const handle = await loadForBrowser(cookie);
      const { challenge } = handle;
      if (challenge.purpose !== purpose || challenge.status === "proven") {
        throw expired();
      }
      const counted = await update(handle, { attempts: challenge.attempts + 1 });
      if (challenge.attempts >= MAX_CODE_ATTEMPTS) {
        await deps.store.remove(handle.id);
        throw expired();
      }
      if (!challenge.deliverable || !safeEqual(challenge.codeHash, hashCode(handle.id, code.trim()))) {
        throw rejected();
      }
      return update(counted, { status: "proven" });
    },

    /** Returns the proven challenge once the link was approved elsewhere. */
    async claim(cookie: string | null | undefined): Promise<ChallengeHandle | null> {
      const handle = await loadForBrowser(cookie);
      if (handle.challenge.status === "pending") {
        return null;
      }
      if (handle.challenge.status !== "approved") {
        throw expired();
      }
      return update(handle, { status: "proven" });
    },

    async proven(cookie: string | null | undefined, purpose: ChallengePurpose) {
      const handle = await loadForBrowser(cookie);
      if (handle.challenge.purpose !== purpose || handle.challenge.status !== "proven") {
        throw expired();
      }
      return handle;
    },

    async consume(handle: ChallengeHandle) {
      if (!(await deps.store.remove(handle.id, handle.raw))) {
        throw expired();
      }
      return handle.challenge;
    },

    async describeLink(token: string) {
      const { challenge } = await loadLink(token);
      return { appName: challenge.appName, email: challenge.email, choices: challenge.choices };
    },

    async answerLink(token: string, choice: number | null) {
      const handle = await loadLink(token);
      if (choice !== handle.challenge.match) {
        await deps.store.remove(handle.id);
        return false;
      }
      await update(handle, { status: "approved" });
      return true;
    },
  };
}
