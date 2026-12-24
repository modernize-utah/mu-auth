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
      autoComplete="email"
      autoCapitalize="none"
      spellCheck={false}
      placeholder="Enter your email address"
      required
      {...props}
    />
  );
}

export function PasswordField({ label = "Password", ...props }: ValueProps) {
  return <AuthInput label={label} type="password" autoComplete="current-password" required maxLength={128} {...props} />;
}

export function CodeField({ label = "Code", ...props }: ValueProps) {
  return <AuthInput label={label} inputMode="numeric" autoComplete="one-time-code" required {...props} />;
}

export function NameField({ label = "Name", ...props }: ValueProps) {
  return <AuthInput label={label} autoComplete="name" required maxLength={80} {...props} />;
}
