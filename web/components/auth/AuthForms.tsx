"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import {
  acceptInviteAction, confirmMfaSetupAction, finishMfaSetupAction, recoveryCodeAction, requestCodeAction, startInviteAction,
  verifyCodeAction, verifyLinkAction, verifyMfaAction, type FormState,
} from "@/app/(public)/sign-in/actions";

function Submit({ children, secondary }: { children: React.ReactNode; secondary?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={`ve-btn${secondary ? " ve-btn--secondary" : ""}`} disabled={pending} aria-busy={pending}>
      {pending ? "One moment…" : children}
    </button>
  );
}

function ErrorLine({ state, id }: { state: FormState; id: string }) {
  return (
    <p id={id} className="ve-error" role="alert" aria-live="assertive">
      {state?.error ?? ""}
    </p>
  );
}

export function EmailForm({ next }: { next?: string }) {
  const [state, action] = useActionState(requestCodeAction, undefined);
  return (
    <form action={action} className="ve-form" noValidate>
      <input type="hidden" name="next" value={next ?? ""} />
      <div className="ve-field">
        <label className="ve-label" htmlFor="email">Email address</label>
        <input id="email" name="email" type="email" className="ve-input" autoComplete="email" required
          aria-describedby="email-err" aria-invalid={state?.error ? true : undefined} />
      </div>
      <ErrorLine state={state} id="email-err" />
      <div className="ve-actions"><Submit>Email me a sign-in code</Submit></div>
    </form>
  );
}

function CodeField({ label, hint, autoComplete = "one-time-code" }: { label: string; hint?: string; autoComplete?: string }) {
  return (
    <div className="ve-field">
      <label className="ve-label" htmlFor="code">{label}</label>
      {hint && <p className="ve-hint" id="code-hint">{hint}</p>}
      <input id="code" name="code" className="ve-input ve-input--code" inputMode="numeric" pattern="[0-9 ]*" maxLength={7}
        autoComplete={autoComplete} required aria-describedby={hint ? "code-hint code-err" : "code-err"} />
    </div>
  );
}

export function CodeForm() {
  const [state, action] = useActionState(verifyCodeAction, undefined);
  return (
    <form action={action} className="ve-form">
      <CodeField label="6-digit code" />
      <ErrorLine state={state} id="code-err" />
      <div className="ve-actions"><Submit>Sign in</Submit></div>
    </form>
  );
}

export function LinkForm({ token }: { token: string }) {
  const [state, action] = useActionState(verifyLinkAction, undefined);
  return (
    <form action={action} className="ve-form">
      <input type="hidden" name="token" value={token} />
      <ErrorLine state={state} id="link-err" />
      <div className="ve-actions"><Submit>Continue signing in</Submit></div>
    </form>
  );
}

export function MfaForm() {
  const [state, action] = useActionState(verifyMfaAction, undefined);
  return (
    <form action={action} className="ve-form">
      <CodeField label="Code from your authenticator app" />
      <ErrorLine state={state} id="code-err" />
      <div className="ve-actions"><Submit>Verify</Submit></div>
    </form>
  );
}

export function MfaSetupForm() {
  const [state, action] = useActionState(confirmMfaSetupAction, undefined);
  if (state?.recoveryCodes) {
    return (
      <div className="ve-form">
        <div className="ve-notice" role="status">
          <p><strong>Your authenticator is set up.</strong> Save these recovery codes somewhere safe, such as a password manager. Each one works once if you lose your phone. They won&apos;t be shown again.</p>
        </div>
        <ul className="ve-codes" data-testid="recovery-codes">
          {state.recoveryCodes.map((c) => <li key={c}><code>{c}</code></li>)}
        </ul>
        <form action={finishMfaSetupAction} className="ve-actions"><Submit>I&apos;ve saved them. Continue</Submit></form>
      </div>
    );
  }
  return (
    <form action={action} className="ve-form">
      <CodeField label="Enter the 6-digit code your app shows" />
      <ErrorLine state={state} id="code-err" />
      <div className="ve-actions"><Submit>Turn on two-step sign-in</Submit></div>
    </form>
  );
}

export function RecoveryForm() {
  const [state, action] = useActionState(recoveryCodeAction, undefined);
  return (
    <form action={action} className="ve-form">
      <div className="ve-field">
        <label className="ve-label" htmlFor="code">Recovery code</label>
        <input id="code" name="code" className="ve-input" autoComplete="off" required placeholder="abcd-efgh" aria-describedby="code-err" />
      </div>
      <ErrorLine state={state} id="code-err" />
      <div className="ve-actions"><Submit>Use recovery code</Submit></div>
    </form>
  );
}

export function InviteStartForm({ token }: { token: string }) {
  const [state, action] = useActionState(startInviteAction, undefined);
  return (
    <form action={action} className="ve-form">
      <input type="hidden" name="token" value={token} />
      <ErrorLine state={state} id="inv-err" />
      <div className="ve-actions"><Submit>Email me a sign-in code</Submit></div>
    </form>
  );
}

export function InviteAcceptForm({ token, suggestedName }: { token: string; suggestedName: string }) {
  const [state, action] = useActionState(acceptInviteAction, undefined);
  return (
    <form action={action} className="ve-form">
      <input type="hidden" name="token" value={token} />
      <div className="ve-field">
        <label className="ve-label" htmlFor="display_name">What should Village Explorers call you?</label>
        <input id="display_name" name="display_name" className="ve-input" defaultValue={suggestedName} autoComplete="name" required maxLength={80} />
      </div>
      <ErrorLine state={state} id="acc-err" />
      <div className="ve-actions"><Submit>Accept invitation</Submit></div>
    </form>
  );
}
