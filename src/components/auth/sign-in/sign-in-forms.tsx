"use client";

import { useState, type ReactNode } from "react";
import { CodeField, EmailField, PasswordField } from "@/components/auth/auth-fields";
import { authSubmitClass } from "@/components/auth/auth-screen";
import { ChooseAnotherWay } from "@/components/auth/method-choices";
import { Button } from "@/components/ui/button";

type StepFormProps = {
  pending: boolean;
  onBack?: () => void;
};

export function StepForm({
  pending,
  onBack,
  canSubmit = true,
  submitLabel = "Continue",
  onSubmit,
  children,
  after,
}: StepFormProps & {
  canSubmit?: boolean;
  submitLabel?: string;
  onSubmit: () => void;
  children?: ReactNode;
  after?: ReactNode;
}) {
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {children}
      <Button type="submit" disabled={pending || !canSubmit} className={authSubmitClass}>
        {pending ? "Please wait…" : submitLabel}
      </Button>
      {after}
      {onBack ? <ChooseAnotherWay onClick={onBack} /> : null}
    </form>
  );
}

type EmailProps = { initialEmail?: string; passkeyAutofill?: boolean };
const autoComplete = (autofill?: boolean) => (autofill ? "username webauthn" : "username");

export function PasswordForm({
  onSubmit,
  initialEmail = "",
  passkeyAutofill,
  after,
  ...props
}: StepFormProps & EmailProps & { after?: ReactNode; onSubmit: (email: string, password: string) => void }) {
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  return (
    <StepForm {...props} after={after} onSubmit={() => onSubmit(email, password)}>
      <EmailField id="sign-in-email" autoComplete={autoComplete(passkeyAutofill)} value={email} onChange={setEmail} />
      <PasswordField id="sign-in-password" value={password} onChange={setPassword} />
    </StepForm>
  );
}

export function AuthenticatorForm({ onSubmit, initialEmail = "", ...props }: StepFormProps & EmailProps & { onSubmit: (email: string, code: string) => void }) {
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  return (
    <StepForm {...props} canSubmit={code.trim().length > 0} onSubmit={() => onSubmit(email, code.trim())}>
      <EmailField id="authenticator-email" value={email} onChange={setEmail} />
      <CodeField id="authenticator-code" label="Authenticator code" value={code} onChange={setCode} />
    </StepForm>
  );
}

export function OtpEmailForm({
  onSubmit,
  initialEmail = "",
  passkeyAutofill,
  submitLabel = "Email me a code",
  ...props
}: StepFormProps & EmailProps & { submitLabel?: string; onSubmit: (email: string) => void }) {
  const [email, setEmail] = useState(initialEmail);
  return (
    <StepForm {...props} submitLabel={submitLabel} onSubmit={() => onSubmit(email)}>
      <EmailField id="otp-email" autoComplete={autoComplete(passkeyAutofill)} value={email} onChange={setEmail} />
    </StepForm>
  );
}

export function CodeForm({
  id,
  label,
  inputMode = "numeric",
  onSubmit,
  after,
  ...props
}: StepFormProps & {
  id: string;
  label: string;
  inputMode?: "numeric" | "text";
  after?: ReactNode;
  onSubmit: (code: string) => void;
}) {
  const [code, setCode] = useState("");
  return (
    <StepForm {...props} canSubmit={code.trim().length > 0} onSubmit={() => onSubmit(code.trim())} after={after}>
      <CodeField id={id} label={label} inputMode={inputMode} autoFocus value={code} onChange={setCode} />
    </StepForm>
  );
}

export function PasskeyStep({
  pending,
  onBack,
  label = "Continue",
  onContinue,
}: StepFormProps & { label?: string; onContinue: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <Button type="button" disabled={pending} className={authSubmitClass} onClick={onContinue}>
        {pending ? "Waiting for your passkey…" : label}
      </Button>
      {onBack ? <ChooseAnotherWay onClick={onBack} /> : null}
    </div>
  );
}
