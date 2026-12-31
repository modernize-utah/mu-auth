import { authClient } from "@/lib/auth-client";
import { AuthFlowError, unwrap } from "@/lib/auth-flow";

export type ChallengePurpose = "sign-in" | "sign-up" | "reset" | "verify";
export type StartedChallenge = { match: number | null; cooldown: number };
export type OwnershipProof = { methods: Array<"password" | "authenticator">; canDiscard: boolean };
export type ChallengeResult =
  | { status: "pending" | "verified" | "signed-in" | "reset" }
  | ({ status: "proof-required" } & OwnershipProof);

async function post<T>(path: string, body: object, fallback: string): Promise<T> {
  const data = unwrap(await authClient.$fetch<T>(path, { method: "POST", body }), fallback);
  if (!data) {
    throw new AuthFlowError(fallback);
  }
  return data;
}

export function startChallenge(input: { email?: string; purpose: ChallengePurpose; name?: string; clientId?: string | null }) {
  return post<StartedChallenge>("/email-challenge/start", input, "Could not send the code.");
}

export function verifyChallenge(purpose: ChallengePurpose, code: string) {
  return post<ChallengeResult>("/email-challenge/verify", { purpose, code }, "That code was not accepted.");
}

export function pollChallenge() {
  return post<ChallengeResult>("/email-challenge/poll", {}, "That sign-in request expired.");
}

export function proveOwnership(purpose: "sign-in" | "reset", method: "password" | "authenticator" | "discard", value = "") {
  return post<ChallengeResult>("/email-challenge/ownership", { purpose, method, value }, "That was not accepted.");
}

export function resetPassword(password: string) {
  return post<ChallengeResult>("/email-challenge/reset", { password }, "Could not reset the password.");
}

export function answerEmailLink(token: string, choice: number | null) {
  return post<{ approved: boolean }>("/email-link/answer", { token, choice }, "That sign-in request expired.");
}
