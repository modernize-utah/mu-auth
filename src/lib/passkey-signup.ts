export type PasskeySignUpDetails = {
  name: string;
  email: string;
};

export function passkeySignUpContext(name: string, email: string): string {
  return JSON.stringify({ name: name.trim(), email: email.trim().toLowerCase() });
}
