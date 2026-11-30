import { createAuthClient } from "better-auth/react";
import { emailOTPClient, jwtClient, magicLinkClient, usernameClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({
  plugins: [usernameClient(), magicLinkClient(), emailOTPClient(), jwtClient()],
});
