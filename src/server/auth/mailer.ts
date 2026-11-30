export type AuthEmail = {
  to: string;
  subject: string;
  text: string;
};

export function sendAuthEmail(message: AuthEmail): void {
  if (process.env.AUTH_EMAIL_MODE !== "log") {
    throw new Error(
      "Email delivery is not configured. Set AUTH_EMAIL_MODE=log for local development, or send the message from sendAuthEmail.",
    );
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_EMAIL_MODE=log cannot be used in production");
  }
  console.info(`[auth-email] to=${message.to} subject=${message.subject}\n${message.text}`);
}
