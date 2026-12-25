import { HttpError } from "@/server/http/errors";

export const CHECK_PASSWORD_CONTRACT = {
  method: "POST",
  fields: {
    password: { type: "string", required: true, minLength: 12, maxLength: 128 },
  },
} as const;

function requirePassword(value: string) {
  if (value.length < 12 || value.length > 128) {
    throw new HttpError("Password must be 12 to 128 characters.", 400, "INVALID_REQUEST");
  }
  return value;
}

export function createPasswordCheckService(deps: {
  findPasswordHash: (userId: string) => Promise<string | null>;
  verifyPassword: (hash: string, password: string) => Promise<boolean>;
}) {
  return {
    async check(userId: string, password: string) {
      const candidate = requirePassword(password);
      const hash = await deps.findPasswordHash(userId);
      if (!hash) {
        throw new HttpError("This account does not have a password.", 400, "PASSWORD_NOT_SET");
      }
      if (!(await deps.verifyPassword(hash, candidate))) {
        throw new HttpError("The password was not accepted.", 401, "INVALID_PASSWORD");
      }
      return { status: true as const };
    },
  };
}
