"use client";

import type { ComponentProps } from "react";
import { authControlClass } from "@/components/auth/auth-screen";
import { FormField } from "@/components/layout/form-field";
import { Input } from "@/components/ui/input";

type ValueProps = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  label?: string;
  hint?: string;
} & Omit<ComponentProps<typeof Input>, "id" | "value" | "onChange">;

function AuthInput({ id, label, hint, value, onChange, ...props }: ValueProps & { label: string }) {
  return (
    <FormField id={id} label={label} hint={hint}>
      {(control) => (
        <Input
          {...control}
          {...props}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={authControlClass}
        />
      )}
    </FormField>
  );
}

export function EmailField({ label = "Email address", ...props }: ValueProps) {
  return (
    <AuthInput
      label={label}
      type="email"
      autoComplete="username"
      autoCapitalize="none"
      spellCheck={false}
      placeholder="Enter your email address"
      required
      {...props}
    />
  );
}

const PASSWORD_RULES = { passwordrules: "minlength: 12; maxlength: 128;" } as object;

export function PasswordField({ label = "Password", ...props }: ValueProps) {
  return <AuthInput label={label} type="password" autoComplete="current-password" required maxLength={128} {...props} />;
}

export function NewPasswordField({ label = "Password", ...props }: ValueProps) {
  return <PasswordField label={label} autoComplete="new-password" minLength={12} hint="12 to 128 characters." {...PASSWORD_RULES} {...props} />;
}

export function CodeField({ label = "Code", ...props }: ValueProps) {
  return <AuthInput label={label} inputMode="numeric" autoComplete="one-time-code" required {...props} />;
}

export function NameField({ label = "Name", ...props }: ValueProps) {
  return <AuthInput label={label} autoComplete="name" required maxLength={80} {...props} />;
}
