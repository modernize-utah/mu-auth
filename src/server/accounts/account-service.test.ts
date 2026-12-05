import { createAccountService, type AccountRecord, type AccountRepository } from "@/server/accounts/account-service";
import { AccountAccessError } from "@/server/accounts/errors";
import { TenantScopeError, ValidationError } from "@/server/tenancy/errors";

function memoryRepository() {
  const accounts = new Map<string, AccountRecord & { ownerUserId: string }>();
  const repository: AccountRepository = {
    async create(input) {
      accounts.set(input.id, {
        id: input.id,
        slug: input.slug,
        title: input.title,
        description: input.description,
        imageUrl: input.imageUrl,
        clientId: input.clientId,
        clientSecretHash: input.clientSecretHash,
        providers: input.providers,
        domains: [],
        callbacks: [],
        allowlist: [],
        role: "owner",
        ownerUserId: input.ownerUserId,
      });
    },
    async findForMember(accountId, userId) {
      const account = accounts.get(accountId);
      if (!account || account.ownerUserId !== userId) {
        return null;
      }
      return account;
    },
    async listForUser(userId) {
      return [...accounts.values()]
        .filter((account) => account.ownerUserId === userId)
        .map(({ ownerUserId: _owner, clientSecretHash, ...account }) => ({
          ...account,
          hasClientSecret: Boolean(clientSecretHash),
        }));
    },
    async replaceConfig(accountId, input) {
      const account = accounts.get(accountId);
      if (!account) {
        return;
      }
      accounts.set(accountId, {
        ...account,
        title: input.title,
        description: input.description,
        imageUrl: input.imageUrl,
        providers: input.providers,
        domains: input.domains,
        callbacks: input.callbacks,
        allowlist: input.allowlist,
        clientSecretHash:
          input.clientSecretHash === undefined ? account.clientSecretHash : input.clientSecretHash,
      });
    },
  };
  return { accounts, repository };
}

describe("account service", () => {
  it("creates an account the user owns and returns the client secret once", async () => {
    const { accounts, repository } = memoryRepository();
    const service = createAccountService(repository, () => ({
      id: "tenant_clockedin",
      clientId: "muc_clockedinclientid1",
      clientSecret: "mus_secret_value_once",
    }));
    const created = await service.create("user_owner1", {
      title: "Clocked In",
      slug: "clocked-in",
      description: "Time tracking",
    });
    expect(created.clientSecret).toBe("mus_secret_value_once");
    expect(created.role).toBe("owner");
    expect(created.providers).toEqual(["username-password", "email-password", "otp", "magic-link"]);
    expect(accounts.get("tenant_clockedin")?.clientSecretHash).not.toBe("mus_secret_value_once");
    expect(await service.get("user_other99", "tenant_clockedin")).toBeNull();
  });

  it("stores an https image and does not write the account when the upload fails", async () => {
    const { accounts, repository } = memoryRepository();
    let writes = 0;
    const counting: AccountRepository = {
      ...repository,
      async create(input) {
        writes += 1;
        await repository.create(input);
      },
    };
    const service = createAccountService(counting, () => ({
      id: "tenant_clockedin",
      clientId: "muc_clockedinclientid1",
      clientSecret: "mus_secret_value_once",
    }));
    const created = await service.create("user_owner1", {
      title: "Clocked In",
      slug: "clocked-in",
      imageUrl: "https://cdn.example.com/logo.png",
    });
    expect(created.imageUrl).toBe("https://cdn.example.com/logo.png");
    expect(accounts.get("tenant_clockedin")?.imageUrl).toBe("https://cdn.example.com/logo.png");

    await expect(
      service.create("user_owner1", {
        title: "Clocked In",
        slug: "clocked-in",
        resolveImageUrl: async () => {
          throw new ValidationError("Image must be a PNG, JPEG, WebP, or GIF under 2 MB");
        },
      }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(writes).toBe(1);
    await expect(
      service.create("user_owner1", {
        title: "Clocked In",
        slug: "clocked-in",
        imageUrl: "http://cdn.example.com/logo.png",
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("rejects a member update and a row that belongs to another account", async () => {
    const repository: AccountRepository = {
      async create() {
        throw new Error("unused");
      },
      async listForUser() {
        return [];
      },
      async replaceConfig() {
        throw new Error("should not write");
      },
      async findForMember(accountId) {
        if (accountId === "tenant_member1") {
          return {
            id: "tenant_member1",
            slug: "member",
            title: "Member",
            description: "",
            imageUrl: null,
            clientId: "muc_memberclientid1234",
            clientSecretHash: null,
            providers: ["email-password"],
            domains: [],
            callbacks: [],
            allowlist: [],
            role: "member",
          };
        }
        return {
          id: "tenant_otheracc",
          slug: "other",
          title: "Other",
          description: "",
          imageUrl: null,
          clientId: "muc_otherclientid12345",
          clientSecretHash: null,
          providers: ["email-password"],
          domains: [],
          callbacks: [],
          allowlist: [],
          role: "owner",
        };
      },
    };
    const service = createAccountService(repository);
    await expect(service.get("user_member1", "tenant_member1")).resolves.toBeNull();
    await expect(
      service.update("user_member1", "tenant_member1", {
        title: "Changed",
        description: "",
        providers: ["email-password"],
        domains: [],
        callbacks: [],
        allowlist: [],
      }),
    ).rejects.toBeInstanceOf(AccountAccessError);
    await expect(service.get("user_owner1", "tenant_requested")).rejects.toBeInstanceOf(TenantScopeError);
  });

  it("lists accounts this person owns or administers", async () => {
    const repository: AccountRepository = {
      async create() {
        throw new Error("unused");
      },
      async findForMember() {
        return null;
      },
      async replaceConfig() {
        throw new Error("unused");
      },
      async listForUser() {
        return [
          {
            id: "tenant_ownedacct",
            slug: "owned",
            title: "Owned",
            description: "",
            imageUrl: null,
            clientId: "muc_ownedclientid12345",
            providers: ["email-password"],
            domains: [],
            callbacks: [],
            allowlist: [],
            role: "owner",
            hasClientSecret: false,
          },
          {
            id: "tenant_signedin1",
            slug: "signed",
            title: "Signed in",
            description: "",
            imageUrl: null,
            clientId: "muc_signedclientid1234",
            providers: ["email-password"],
            domains: [],
            callbacks: [],
            allowlist: [],
            role: "member",
            hasClientSecret: false,
          },
        ];
      },
    };
    const service = createAccountService(repository);
    const visible = await service.list("user_owner1");
    expect(visible.map((account) => account.title)).toEqual(["Owned"]);
  });

  it("stores an uploaded image on update and does not write when the upload fails", async () => {
    const { accounts, repository } = memoryRepository();
    const service = createAccountService(repository, () => ({
      id: "tenant_clockedin",
      clientId: "muc_clockedinclientid1",
      clientSecret: "mus_secret_value_once",
    }));
    await service.create("user_owner1", { title: "Clocked In", slug: "clocked-in" });
    const updated = await service.update("user_owner1", "tenant_clockedin", {
      title: "Clocked In",
      description: "Time tracking",
      providers: ["email-password"],
      domains: [],
      callbacks: [],
      allowlist: [],
      resolveImageUrl: async () => "https://store.public.blob.vercel-storage.com/tenants/tenant_clockedin/logo.png",
    });
    expect(updated.imageUrl).toBe("https://store.public.blob.vercel-storage.com/tenants/tenant_clockedin/logo.png");
    expect(accounts.get("tenant_clockedin")?.imageUrl).toBe(updated.imageUrl);

    await expect(
      service.update("user_owner1", "tenant_clockedin", {
        title: "Clocked In",
        description: "Time tracking",
        providers: ["email-password"],
        domains: [],
        callbacks: [],
        allowlist: [],
        imageUrl: "https://cdn.example.com/logo.png",
        resolveImageUrl: async () => "https://store.public.blob.vercel-storage.com/tenants/tenant_clockedin/other.png",
      }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(accounts.get("tenant_clockedin")?.imageUrl).toBe(updated.imageUrl);

    await expect(
      service.update("user_owner1", "tenant_clockedin", {
        title: "Clocked In",
        description: "Time tracking",
        providers: ["email-password"],
        domains: [],
        callbacks: [],
        allowlist: [],
        resolveImageUrl: async () => {
          throw new ValidationError("Image must be a PNG, JPEG, WebP, or GIF under 2 MB");
        },
      }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(accounts.get("tenant_clockedin")?.imageUrl).toBe(updated.imageUrl);
  });
});
