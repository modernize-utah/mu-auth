import { sendAuthEmail } from "@/server/auth/mailer";

function setNodeEnv(value: string | undefined) {
  (process.env as { NODE_ENV?: string }).NODE_ENV = value;
}

describe("auth email", () => {
  const previousMode = process.env.AUTH_EMAIL_MODE;
  const previousNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.AUTH_EMAIL_MODE = previousMode;
    setNodeEnv(previousNodeEnv);
  });

  it("prints the message only outside production when log delivery is selected", () => {
    setNodeEnv("development");
    process.env.AUTH_EMAIL_MODE = "log";
    const info = jest.spyOn(console, "info").mockImplementation(() => undefined);
    sendAuthEmail({ to: "ada@example.com", subject: "Sign in", text: "https://app.test/magic" });
    expect(info).toHaveBeenCalledWith(expect.stringContaining("https://app.test/magic"));
    info.mockRestore();
  });

  it("refuses to print mail in production", () => {
    setNodeEnv("production");
    process.env.AUTH_EMAIL_MODE = "log";
    expect(() =>
      sendAuthEmail({ to: "ada@example.com", subject: "Sign in", text: "secret-link" }),
    ).toThrow(/cannot be used in production/);
  });
});
