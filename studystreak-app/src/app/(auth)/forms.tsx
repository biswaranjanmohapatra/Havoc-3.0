'use client';
import { useActionState, useState } from 'react';
import Link from 'next/link';
import { Eye, EyeOff, MailCheck } from 'lucide-react';
import { Button, Field, Input } from '@/components/ui';
import { requestPasswordReset, resendVerification, signIn, signUp, updatePassword, type AuthState } from './actions';

function Alert({ tone, children }: { tone: 'error' | 'success' | 'info'; children: React.ReactNode }) {
  const cls = { error: 'bg-danger-soft text-danger', success: 'bg-accent-soft text-accent', info: 'bg-surface-2 text-muted' }[tone];
  return <div role={tone === 'error' ? 'alert' : 'status'} className={`rounded-xl px-3.5 py-3 text-sm ${cls}`}>{children}</div>;
}

function PasswordInput({ id, name, autoComplete, error }: { id: string; name: string; autoComplete: string; error?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input id={id} name={name} type={show ? 'text' : 'password'} autoComplete={autoComplete} required aria-invalid={!!error} className="pr-10" />
      <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-0 grid w-10 place-items-center text-subtle hover:text-fg" aria-label={show ? 'Hide password' : 'Show password'}>
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

function ResendVerification({ email }: { email: string }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(resendVerification, {});
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="email" value={email} />
      <Button type="submit" variant="outline" className="w-full" loading={pending}>Resend verification email</Button>
      {state.success && <p className="text-center text-xs text-muted">{state.success}</p>}
      {state.error && <p className="text-center text-xs text-danger">{state.error}</p>}
    </form>
  );
}

const ERRORS: Record<string, string> = {
  otp_expired: 'That link has expired. Request a new one below.',
  link_invalid: 'That link is invalid or has already been used.',
};

export function LoginForm({ next, error, notice }: { next?: string; error?: string; notice?: string }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(signIn, {});
  const fe = state.fieldErrors ?? {};
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Welcome back</h1>
        <p className="mt-1 text-muted">Log in to keep your streak going.</p>
      </div>
      {error && !state.error && <Alert tone="error">{ERRORS[error] ?? 'Something went wrong with that link.'}</Alert>}
      {notice && !state.error && <Alert tone="info">{notice}</Alert>}
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <form action={action} className="space-y-4" noValidate>
        <input type="hidden" name="next" value={next ?? ''} />
        <Field label="Email" htmlFor="email" error={fe.email}>
          <Input id="email" name="email" type="email" autoComplete="email" required defaultValue={state.values?.email} aria-invalid={!!fe.email} />
        </Field>
        <Field label="Password" htmlFor="password" error={fe.password}>
          <PasswordInput id="password" name="password" autoComplete="current-password" error={fe.password} />
        </Field>
        <div className="flex justify-end">
          <Link href="/forgot-password" className="text-sm font-medium text-primary hover:underline">Forgot password?</Link>
        </div>
        <Button type="submit" size="lg" className="w-full" loading={pending}>Log in</Button>
      </form>
      {state.needsVerification && <ResendVerification email={state.needsVerification} />}
      <p className="text-center text-sm text-muted">
        New to StudyStreak? <Link href="/register" className="font-medium text-primary hover:underline">Create an account</Link>
      </p>
    </div>
  );
}

export function RegisterForm() {
  const [state, action, pending] = useActionState<AuthState, FormData>(signUp, {});
  const fe = state.fieldErrors ?? {};

  if (state.success) {
    return (
      <div className="space-y-5 text-center">
        <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-accent-soft text-accent"><MailCheck className="size-7" /></div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Check your inbox</h1>
        <p className="text-muted">
          We sent a verification link to <strong className="text-fg">{state.success}</strong>. Open it to activate your account, then log in.
        </p>
        <ResendVerification email={state.success} />
        <Link href="/login" className="block text-sm font-medium text-primary hover:underline">Back to log in</Link>
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Start your streak</h1>
        <p className="mt-1 text-muted">Free, private, and ready in a minute.</p>
      </div>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <form action={action} className="space-y-4" noValidate onSubmit={(e) => { const el = e.currentTarget.elements.namedItem('timezone') as HTMLInputElement; el.value = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; }}>
        <input type="hidden" name="timezone" defaultValue="UTC" />
        <Field label="Your name" htmlFor="display_name" error={fe.display_name}>
          <Input id="display_name" name="display_name" autoComplete="name" required maxLength={60} defaultValue={state.values?.display_name} aria-invalid={!!fe.display_name} />
        </Field>
        <Field label="Email" htmlFor="email" error={fe.email}>
          <Input id="email" name="email" type="email" autoComplete="email" required defaultValue={state.values?.email} aria-invalid={!!fe.email} />
        </Field>
        <Field label="Password" htmlFor="password" error={fe.password} hint="At least 8 characters, with a letter and a number.">
          <PasswordInput id="password" name="password" autoComplete="new-password" error={fe.password} />
        </Field>
        <Field label="Confirm password" htmlFor="confirm" error={fe.confirm}>
          <PasswordInput id="confirm" name="confirm" autoComplete="new-password" error={fe.confirm} />
        </Field>
        <label className="flex items-start gap-2.5 text-sm text-muted">
          <input type="checkbox" name="terms" className="mt-0.5 size-4 accent-[var(--primary)]" />
          <span>I agree to use StudyStreak responsibly and understand my data is stored securely and can be exported or deleted at any time.</span>
        </label>
        {fe.terms && <p className="text-xs text-danger">{fe.terms}</p>}
        <Button type="submit" size="lg" className="w-full" loading={pending}>Create account</Button>
      </form>
      <p className="text-center text-sm text-muted">
        Already have an account? <Link href="/login" className="font-medium text-primary hover:underline">Log in</Link>
      </p>
    </div>
  );
}

export function ForgotForm() {
  const [state, action, pending] = useActionState<AuthState, FormData>(requestPasswordReset, {});
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Reset your password</h1>
        <p className="mt-1 text-muted">Enter your email and we&apos;ll send you a reset link.</p>
      </div>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.success ? (
        <Alert tone="success">{state.success}</Alert>
      ) : (
        <form action={action} className="space-y-4" noValidate>
          <Field label="Email" htmlFor="email" error={state.fieldErrors?.email}>
            <Input id="email" name="email" type="email" autoComplete="email" required aria-invalid={!!state.fieldErrors?.email} />
          </Field>
          <Button type="submit" size="lg" className="w-full" loading={pending}>Send reset link</Button>
        </form>
      )}
      <Link href="/login" className="block text-center text-sm font-medium text-primary hover:underline">Back to log in</Link>
    </div>
  );
}

export function ResetForm() {
  const [state, action, pending] = useActionState<AuthState, FormData>(updatePassword, {});
  const fe = state.fieldErrors ?? {};
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Choose a new password</h1>
        <p className="mt-1 text-muted">You&apos;ll stay signed in on this device.</p>
      </div>
      {state.error && <Alert tone="error">{state.error} <Link href="/forgot-password" className="underline">Get a new link</Link></Alert>}
      <form action={action} className="space-y-4" noValidate>
        <Field label="New password" htmlFor="password" error={fe.password} hint="At least 8 characters, with a letter and a number.">
          <PasswordInput id="password" name="password" autoComplete="new-password" error={fe.password} />
        </Field>
        <Field label="Confirm new password" htmlFor="confirm" error={fe.confirm}>
          <PasswordInput id="confirm" name="confirm" autoComplete="new-password" error={fe.confirm} />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={pending}>Update password</Button>
      </form>
    </div>
  );
}
