// Local stand-in for Resend so end-to-end tests can read email codes.
// Start the app with AUTH_EMAIL_MODE=send RESEND_API_KEY=e2e EMAIL_FROM=e2e@example.org RESEND_API_URL=http://127.0.0.1:4011/emails
import { createServer } from "node:http";

const inbox = new Map();
const port = Number(process.env.E2E_MAILBOX_PORT ?? 4011);

createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", "http://localhost");
  response.setHeader("content-type", "application/json");
  if (request.method === "POST") {
    let body = "";
    for await (const chunk of request) body += chunk;
    const message = JSON.parse(body);
    for (const to of [message.to].flat()) inbox.set(to, message);
    response.end(JSON.stringify({ id: "e2e" }));
    return;
  }
  const message = inbox.get(url.searchParams.get("to"));
  response.statusCode = message ? 200 : 404;
  response.end(JSON.stringify(message ?? {}));
}).listen(port, "127.0.0.1");
