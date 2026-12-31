"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CodeField, PasswordField } from "@/components/auth/auth-fields";
import { CodeForm, StepForm } from "@/components/auth/sign-in/sign-in-forms";
import { Button } from "@/components/ui/button";
import { useAsyncAction } from "@/hooks/use-async-action";
import {
  pollChallenge,
  proveOwnership,
  startChallenge,
  verifyChallenge,
  type ChallengeResult,
  type OwnershipProof,
} from "@/lib/email-challenge-client";

export function LinkButton({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <Button type="button" variant="link" disabled={disabled} className="h-auto self-center px-1 py-1 text-sm" onClick={onClick}>
      {children}
    </Button>
  );
}

function Resend({ cooldown, pending, onResend }: { cooldown: number; pending: boolean; onResend: () => void }) {
  const [left, setLeft] = useState(cooldown);
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  return (
    <LinkButton disabled={pending || left > 0} onClick={onResend}>
      {left > 0 ? `Send a new code in ${left}s` : "Send a new code"}
    </LinkButton>
  );
}

function useApprovalPolling(active: boolean, onResult: (result: ChallengeResult) => void, onError: (message: string) => void) {
  const handlers = useRef({ onResult, onError });
  useEffect(() => {
    handlers.current = { onResult, onError };
  });
  useEffect(() => {
    if (!active) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const result = await pollChallenge();
        if (stopped) return;
        if (result.status !== "pending") {
          handlers.current.onResult(result);
          return;
        }
      } catch (error) {
        if (!stopped && navigator.onLine !== false) {
          handlers.current.onError(error instanceof Error ? error.message : "That sign-in request expired.");
          return;
        }
      }
      if (!stopped) timer = setTimeout(tick, 2500);
    };
    timer = setTimeout(tick, 2500);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [active]);
}

/** Waits for a typed code or, when `match` is set, for approval from the emailed link. */
export function EmailCodeStep({
  id,
  pending,
  cooldown,
  match = null,
  onBack,
  onSubmit,
  onResend,
  onApproved,
  onError,
}: {
  id: string;
  pending: boolean;
  cooldown: number;
  match?: number | null;
  onBack?: () => void;
  onSubmit: (code: string) => void;
  onResend: () => void;
  onApproved?: (result: ChallengeResult) => void;
  onError?: (message: string) => void;
}) {
  useApprovalPolling(
    match !== null && !pending && Boolean(onApproved),
    (result) => onApproved?.(result),
    (message) => onError?.(message),
  );
  return (
    <>
      <CodeForm
        id={id}
        label="Code"
        pending={pending}
        onBack={onBack}
        onSubmit={onSubmit}
        after={<Resend cooldown={cooldown} pending={pending} onResend={onResend} />}
      />
      {match !== null ? (
        <div className="rounded-xl border border-border px-4 py-3 text-center text-sm text-muted-foreground">
          <p>Or open the link in the email and choose this number. Keep this screen open.</p>
          <p className="mt-1 text-3xl font-semibold text-foreground" data-testid="match-number">
            <span className="sr-only">Matching number </span>
            {match}
          </p>
        </div>
      ) : null}
    </>
  );
}

export function OwnershipStep({
  purpose,
  proof,
  pending,
  run,
  onDone,
  onBack,
}: {
  purpose: "sign-in" | "reset";
  proof: OwnershipProof;
  pending: boolean;
  run: (task: () => Promise<void | "keep-pending">) => Promise<void>;
  onDone: (result: ChallengeResult) => void | "keep-pending";
  onBack?: () => void;
}) {
  const [method, setMethod] = useState(proof.methods[0]);
  const [value, setValue] = useState("");
  const submit = (chosen: "password" | "authenticator" | "discard") =>
    void run(async () => onDone(await proveOwnership(purpose, chosen, value)));
  const other = proof.methods.find((item) => item !== method);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        {proof.canDiscard
          ? "This email was not verified when the account was created. Confirm one of its sign-in details to keep them. If you use a passkey or provider, sign in that way and verify your email there."
          : "Enter the password your parent set. We only ask once."}
      </p>
      {method ? (
        <StepForm
          pending={pending}
          onBack={onBack}
          canSubmit={value.length > 0}
          onSubmit={() => submit(method)}
          after={
            other ? (
              <LinkButton
                onClick={() => {
                  setMethod(other);
                  setValue("");
                }}
              >
                {other === "password" ? "Use your password" : "Use your authenticator app"}
              </LinkButton>
            ) : null
          }
        >
          {method === "password" ? (
            <PasswordField id="ownership-proof" value={value} onChange={setValue} />
          ) : (
            <CodeField id="ownership-proof" label="Authenticator code" value={value} onChange={setValue} />
          )}
        </StepForm>
      ) : null}
      {proof.canDiscard ? (
        <div className="flex flex-col gap-2 border-t pt-4">
          <p className="text-sm text-muted-foreground">
            Not yours? Continue without them. The old password, passkeys, and provider connections are removed.
          </p>
          <Button type="button" variant="outline" disabled={pending} onClick={() => submit("discard")}>
            Remove old sign-in details
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/** Verifies the email of the person who is signed in. */
export function VerifyEmail({ email, onVerified }: { email: string; onVerified: () => void | Promise<void> }) {
  const [sent, setSent] = useState<{ cooldown: number; round: number } | null>(null);
  const { pending, error, run } = useAsyncAction("Could not verify your email.");
  const send = () =>
    void run(async () => {
      const { cooldown } = await startChallenge({ purpose: "verify" });
      setSent({ cooldown, round: (sent?.round ?? 0) + 1 });
    });
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        {sent ? `We sent a code to ${email}.` : `Confirm that ${email} is yours to keep your sign-in methods and recover your account.`}
      </p>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {sent ? (
        <EmailCodeStep
          key={sent.round}
          id="verify-email-code"
          pending={pending}
          cooldown={sent.cooldown}
          onResend={send}
          onSubmit={(code) =>
            void run(async () => {
              await verifyChallenge("verify", code);
              await onVerified();
            })
          }
        />
      ) : (
        <Button type="button" disabled={pending} onClick={send}>
          {pending ? "Please wait…" : "Email me a code"}
        </Button>
      )}
    </div>
  );
}
