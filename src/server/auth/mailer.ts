import "server-only";
export type AuthEmail = {
  to: string;
  subject: string;
  text: string;
};

export async function sendAuthEmail(message: AuthEmail): Promise<void> {
  if (process.env.AUTH_EMAIL_MODE === "log") {
    if (process.env.NODE_ENV === "production") {
      throw new Error("AUTH_EMAIL_MODE=log cannot be used in production");
    }
    console.info(`[auth-email] to=${message.to} subject=${message.subject}\n${message.text}`);
    return;
  }

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) {
    throw new Error("Email delivery is not configured. Set RESEND_API_KEY and EMAIL_FROM.");
  }

  const response = await fetch(process.env.RESEND_API_URL || "https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [message.to],
      subject: message.subject,
      text: message.text,
    }),
  });
  if (!response.ok) {
    throw new Error("The email could not be sent.");
  }
}
