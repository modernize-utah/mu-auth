import "server-only";
import { createAccountService } from "@/server/accounts/account-service";
import { createAccountRepository } from "@/server/accounts/account-repository";
import { hasDatabase } from "@/server/db/client";

export function getAccountService() {
  if (!hasDatabase()) {
    return null;
  }
  return createAccountService(createAccountRepository());
}
