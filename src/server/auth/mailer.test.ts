import { sendAuthEmail } from "@/server/auth/mailer";

function setNodeEnv(value: string | undefined) {
  (process.env as { NODE_ENV?: string }).NODE_ENV = value;
}

describe("auth email", () => {
  const previousMode = process.env.AUTH_EMAIL_MODE;
  const previousNodeEnv = process.env.NODE_ENV;
  const previousKey = process.env.RESEND_API_KEY;
  const previousFrom = process.env.EMAIL_FROM;

  afterEach(() => {
    process.env.AUTH_EMAIL_MODE = previousMode;
    process.env.RESEND_API_KEY = previousKey;
    process.env.EMAIL_FROM = previousFrom;
    setNodeEnv(previousNodeEnv);
    jest.restoreAllMocks();
  });

  it("prints the message only outside production when log delivery is selected", async () => {
    setNodeEnv("development");
    process.env.AUTH_EMAIL_MODE = "log";
    const info = jest.spyOn(console, "info").mockImplementation(() => undefined);
    await sendAuthEmail({ to: "ada@example.com", subject: "Sign in", text: "https://app.test/magic" });
    expect(info).toHaveBeenCalledWith(expect.stringContaining("https://app.test/magic"));
  });

  it("refuses to print mail in production", async () => {
    setNodeEnv("production");
    process.env.AUTH_EMAIL_MODE = "log";
    await expect(
      sendAuthEmail({ to: "ada@example.com", subject: "Sign in", text: "secret-link" }),
    ).rejects.toThrow(/cannot be used in production/);
  });

  it("sends through Resend when the provider is configured", async () => {
    setNodeEnv("production");
    delete process.env.AUTH_EMAIL_MODE;
    process.env.RESEND_API_KEY = "re_test";
    process.env.EMAIL_FROM = "Modernize Utah <noreply@example.org>";
    const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue(new Response(null, { status: 200 }));

    await sendAuthEmail({ to: "ada@example.com", subject: "Your sign-in code", text: "Your code is 123456." });

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.resend.com/emails",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining("ada@example.com"),
      }),
    );
  });

  it("refuses to send when Resend is not configured", async () => {
    setNodeEnv("production");
    delete process.env.AUTH_EMAIL_MODE;
    delete process.env.RESEND_API_KEY;
    delete process.env.EMAIL_FROM;
    await expect(
      sendAuthEmail({ to: "ada@example.com", subject: "Sign in", text: "hello" }),
    ).rejects.toThrow(/not configured/);
  });
});
