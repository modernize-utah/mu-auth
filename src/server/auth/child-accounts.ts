import { hasIdentityName, hasIdentityUsername } from "@/lib/identity";
import { HttpError } from "@/server/http/errors";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CHILD_EMAIL_DOMAIN = "child.accounts.invalid";
const SIGN_IN_FAILED = "Those child account details were not accepted.";

export const CREATE_CHILD_CONTRACT = {
  method: "POST",
  fields: {
    username: { type: "string", required: true },
    password: { type: "string", required: true, minLength: 12, maxLength: 128 },
    parentAccountEmail: { type: "string", required: true },
    firstName: { type: "string", required: true },
    lastName: { type: "string", required: true },
    allowOauth: { type: "boolean", required: false, default: false },
    childAccountEmail: { type: "string", required: false, requiredWhen: { allowOauth: true } },
  },
} as const;

export type CreateChildInput = {
  username: string;
  password: string;
  parentAccountEmail: string;
  firstName: string;
  lastName: string;
  allowOauth?: boolean;
  childAccountEmail?: string;
};

export type CreatedChild = {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  allowOauth: boolean;
  childAccountEmail: string | null;
};

export type ParentAccount = {
  id: string;
  email: string;
  parentUserId: string | null;
};

export type ChildAccountRecord = {
  id: string;
  email: string;
  username: string;
  name: string;
  parentUserId: string;
  allowOauth: boolean;
  passwordHash: string;
};

export type ChildAccountStore = {
  findParentById(id: string): Promise<ParentAccount | null>;
  findByEmail(email: string): Promise<{ id: string } | null>;
  findByUsername(username: string): Promise<ChildAccountRecord | null>;
  createChild(input: {
    email: string;
    username: string;
    name: string;
    parentUserId: string;
    allowOauth: boolean;
    passwordHash: string;
  }): Promise<ChildAccountRecord>;
};

export function childAccountEmailFor(username: string) {
  return `${username}@${CHILD_EMAIL_DOMAIN}`;
}

export function isSyntheticChildEmail(email: string) {
  return email.endsWith(`@${CHILD_EMAIL_DOMAIN}`);
}

export function restrictedChildMustUseChildSignIn(user: { parentUserId: string | null; allowOauth: boolean }) {
  return Boolean(user.parentUserId) && !user.allowOauth;
}

export function emailCodeSignInAllowed(account: {
  email: string;
  factorOtp: boolean;
  parentUserId: string | null;
  allowOauth: boolean;
}) {
  if (isSyntheticChildEmail(account.email)) {
    return false;
  }
  if (account.factorOtp) {
    return true;
  }
  return restrictedChildMustUseChildSignIn(account);
}

export function restrictedChildMayUseEmailCode(user: {
  email: string;
  parentUserId: string | null;
  allowOauth: boolean;
}) {
  return restrictedChildMustUseChildSignIn(user) && !isSyntheticChildEmail(user.email);
}

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

function requireEmail(value: string, label: string) {
  const email = normalizeEmail(value);
  if (!EMAIL.test(email)) {
    throw new HttpError(`${label} must be a valid email address.`, 400, "INVALID_REQUEST");
  }
  return email;
}

function requireName(value: string, label: string) {
  const name = value.trim();
  if (!hasIdentityName(name) || name.length > 40) {
    throw new HttpError(`${label} is required and must be 40 characters or fewer.`, 400, "INVALID_REQUEST");
  }
  return name;
}

function requireUsername(value: string) {
  const username = value.trim().toLowerCase();
  if (!hasIdentityUsername(username)) {
    throw new HttpError("Username must be 3 to 30 letters, numbers, dots, or underscores.", 400, "INVALID_REQUEST");
  }
  return username;
}

function requirePassword(value: string) {
  if (value.length < 12 || value.length > 128) {
    throw new HttpError("Password must be 12 to 128 characters.", 400, "INVALID_REQUEST");
  }
  return value;
}

export function createChildAccountService(deps: {
  store: ChildAccountStore;
  hashPassword: (password: string) => Promise<string>;
  verifyPassword: (hash: string, password: string) => Promise<boolean>;
  sendEmail: (message: { to: string; subject: string; text: string }) => Promise<void>;
}) {
  return {
    async create(parentUserId: string, input: CreateChildInput): Promise<CreatedChild> {
      const parent = await deps.store.findParentById(parentUserId);
      if (!parent) {
        throw new HttpError("Sign in required", 401);
      }
      if (parent.parentUserId) {
        throw new HttpError("A child account cannot create another child account.", 403, "CHILD_CANNOT_CREATE");
      }

      const parentAccountEmail = requireEmail(input.parentAccountEmail, "Parent account email");
      if (normalizeEmail(parent.email) !== parentAccountEmail) {
        throw new HttpError("Parent account email must match the signed-in account.", 403, "PARENT_EMAIL_MISMATCH");
      }

      const username = requireUsername(input.username);
      const password = requirePassword(input.password);
      const firstName = requireName(input.firstName, "First name");
      const lastName = requireName(input.lastName, "Last name");
      const allowOauth = input.allowOauth === true;
      const requestedEmail = input.childAccountEmail?.trim() ? requireEmail(input.childAccountEmail, "Child account email") : null;

      if (allowOauth && !requestedEmail) {
        throw new HttpError("Child account email is required when OAuth is allowed.", 400, "CHILD_EMAIL_REQUIRED");
      }
      if (requestedEmail && isSyntheticChildEmail(requestedEmail)) {
        throw new HttpError("Child account email must be a real address.", 400, "INVALID_REQUEST");
      }
      if (requestedEmail === parentAccountEmail) {
        throw new HttpError("Child account email must be different from the parent account email.", 400, "INVALID_REQUEST");
      }

      if (await deps.store.findByUsername(username)) {
        throw new HttpError("That username is already taken.", 409, "USERNAME_TAKEN");
      }

      const email = requestedEmail ?? childAccountEmailFor(username);
      if (await deps.store.findByEmail(email)) {
        throw new HttpError("That email is already taken.", 409, "EMAIL_TAKEN");
      }

      const created = await deps.store.createChild({
        email,
        username,
        name: `${firstName} ${lastName}`,
        parentUserId: parent.id,
        allowOauth,
        passwordHash: await deps.hashPassword(password),
      });

      return {
        id: created.id,
        username: created.username,
        firstName,
        lastName,
        allowOauth: created.allowOauth,
        childAccountEmail: requestedEmail,
      };
    },

    async signIn(input: { parentAccountEmail: string; username: string; password: string }) {
      const parentAccountEmail = normalizeEmail(input.parentAccountEmail);
      const username = input.username.trim().toLowerCase();
      const child = await deps.store.findByUsername(username);
      const parent = child ? await deps.store.findParentById(child.parentUserId) : null;
      const passwordMatches = child ? await deps.verifyPassword(child.passwordHash, input.password) : false;

      if (!child || !parent || normalizeEmail(parent.email) !== parentAccountEmail || !passwordMatches) {
        throw new HttpError(SIGN_IN_FAILED, 401, "CHILD_SIGN_IN_REJECTED");
      }

      await deps.sendEmail({
        to: parent.email,
        subject: "Child account signed in",
        text: `${child.name} (${child.username}) signed in to their child account.`,
      });

      return { userId: child.id };
    },
  };
}
