import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const DAY_MS = 24 * 60 * 60 * 1000;

export type UserDeletionTarget = {
  userId: string;
  email: string;
  memberships: Array<{ tenantId: string; role: string; memberCount: number }>;
};

export type DeletionPlan = {
  userId: string;
  email: string;
  deleteTenantIds: string[];
  leaveTenantIds: string[];
};

export type DeletionStore = {
  findByFacebookAccount(accountId: string): Promise<UserDeletionTarget | null>;
  findByUserId(userId: string): Promise<UserDeletionTarget | null>;
  deleteIdentity(plan: DeletionPlan): Promise<void>;
};

export type DataDeletionInput = {
  signedRequest: string | null;
  sessionUserId: string | null;
  originAllowed: boolean;
  confirmed: boolean;
  appSecret: string | null;
  confirmationSecret: string | null;
  now?: number;
};

export type DataDeletionResult =
  | { status: 200; confirmationCode: string }
  | { status: 400 | 401 | 503; error: string };

function decodeBase64Url(value: string): Buffer | null {
  if (!/^[-_A-Za-z0-9]+$/.test(value)) {
    return null;
  }
  const padded = value + "=".repeat((4 - (value.length % 4)) % 4);
  return Buffer.from(padded, "base64url");
}

function signaturesMatch(actual: Buffer, expected: Buffer): boolean {
  if (actual.length !== expected.length) {
    return false;
  }
  return timingSafeEqual(actual, expected);
}

export function readFacebookSignedRequest(
  signedRequest: string,
  appSecret: string,
  now = Date.now(),
): { userId: string } | null {
  const separator = signedRequest.indexOf(".");
  if (separator <= 0 || signedRequest.indexOf(".", separator + 1) !== -1) {
    return null;
  }
  const encodedSignature = signedRequest.slice(0, separator);
  const payload = signedRequest.slice(separator + 1);
  const signature = decodeBase64Url(encodedSignature);
  const body = decodeBase64Url(payload);
  if (!signature || !body || !appSecret) {
    return null;
  }
  const expected = createHmac("sha256", appSecret).update(payload).digest();
  if (!signaturesMatch(signature, expected)) {
    return null;
  }

  let data: { algorithm?: unknown; user_id?: unknown; issued_at?: unknown; expires?: unknown };
  try {
    data = JSON.parse(body.toString("utf8")) as typeof data;
  } catch {
    return null;
  }
  if (data.algorithm !== "HMAC-SHA256" || typeof data.user_id !== "string" || !/^[A-Za-z0-9]{1,64}$/.test(data.user_id)) {
    return null;
  }
  if (typeof data.expires === "number" && data.expires * 1000 < now) {
    return null;
  }
  if (typeof data.issued_at === "number") {
    const issued = data.issued_at * 1000;
    if (issued > now + 5 * 60 * 1000 || now - issued > DAY_MS) {
      return null;
    }
  }
  return { userId: data.user_id };
}

export function planDeletion(target: UserDeletionTarget): DeletionPlan {
  const deleteTenantIds: string[] = [];
  const leaveTenantIds: string[] = [];
  for (const membership of target.memberships) {
    if (membership.memberCount <= 1) {
      deleteTenantIds.push(membership.tenantId);
    } else {
      leaveTenantIds.push(membership.tenantId);
    }
  }
  return {
    userId: target.userId,
    email: target.email,
    deleteTenantIds,
    leaveTenantIds,
  };
}

export function createDeletionConfirmation(secret: string, id = randomBytes(18).toString("base64url")): string {
  const signature = createHmac("sha256", secret).update(id).digest("base64url");
  return `${id}.${signature}`;
}

export function deletionConfirmationIsValid(code: string, secret: string): boolean {
  const separator = code.indexOf(".");
  if (separator <= 0 || code.indexOf(".", separator + 1) !== -1) {
    return false;
  }
  const id = code.slice(0, separator);
  const signature = code.slice(separator + 1);
  if (!/^[-_A-Za-z0-9]{8,128}$/.test(id) || !/^[-_A-Za-z0-9]+$/.test(signature)) {
    return false;
  }
  const expected = createHmac("sha256", secret).update(id).digest("base64url");
  return signaturesMatch(Buffer.from(signature), Buffer.from(expected));
}

export async function requestDataDeletion(
  input: DataDeletionInput,
  store: DeletionStore,
): Promise<DataDeletionResult> {
  if (!input.confirmationSecret) {
    return { status: 503, error: "not_configured" };
  }
  const now = input.now ?? Date.now();

  if (input.signedRequest) {
    if (!input.appSecret) {
      return { status: 503, error: "not_configured" };
    }
    const facebookUser = readFacebookSignedRequest(input.signedRequest, input.appSecret, now);
    if (!facebookUser) {
      return { status: 400, error: "invalid_signed_request" };
    }
    const person = await store.findByFacebookAccount(facebookUser.userId);
    if (person) {
      await store.deleteIdentity(planDeletion(person));
    }
    return { status: 200, confirmationCode: createDeletionConfirmation(input.confirmationSecret) };
  }

  if (!input.sessionUserId || !input.originAllowed) {
    return { status: 401, error: "sign_in_required" };
  }
  if (!input.confirmed) {
    return { status: 400, error: "confirmation_required" };
  }
  const person = await store.findByUserId(input.sessionUserId);
  if (person) {
    await store.deleteIdentity(planDeletion(person));
  }
  return { status: 200, confirmationCode: createDeletionConfirmation(input.confirmationSecret) };
}
