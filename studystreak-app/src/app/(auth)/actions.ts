'use server';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getSiteUrl, getSupabaseConfig } from '@/lib/env';
import { hitRateLimit } from '@/lib/rate-limit';
import { safeNextPath } from '@/lib/routes';
import { forgotSchema, loginSchema, registerSchema, resetSchema } from '@/lib/auth-schemas';
import { isValidTimeZone } from '@/lib/domain/dates';

export type AuthState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  success?: string;
  needsVerification?: string;
  values?: Record<string, string>;
};

async function clientKey(action: string) {
  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'local';
  return `${action}:${ip}`;
}

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const out: Record<string, string> = {};
  for (const i of issues) out[String(i.path[0] ?? 'form')] ??= i.message;
  return out;
}

function notConfigured(): AuthState {
  return { error: 'StudyStreak is not configured yet. Add the Supabase environment variables to enable accounts.' };
}

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  if (!getSupabaseConfig()) return notConfigured();
  const values = { email: String(form.get('email') ?? '') };
  const parsed = loginSchema.safeParse({ email: form.get('email'), password: form.get('password') });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error.issues), values };
  const limit = hitRateLimit(await clientKey('login'), 10, 10 * 60_000);
  if (!limit.ok) return { error: `Too many attempts. Try again in ${Math.ceil(limit.retryAfterSec / 60)} minute(s).`, values };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code === 'email_not_confirmed') {
      return { needsVerification: parsed.data.email, error: 'Please verify your email address first. Check your inbox for the link.', values };
    }
    return { error: 'Incorrect email or password.', values };
  }
  redirect(safeNextPath(String(form.get('next') ?? '')));
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  if (!getSupabaseConfig()) return notConfigured();
  const raw = Object.fromEntries(['display_name', 'email', 'password', 'confirm', 'timezone', 'terms'].map((k) => [k, form.get(k) ?? undefined]));
  const values = { display_name: String(raw.display_name ?? ''), email: String(raw.email ?? '') };
  const parsed = registerSchema.safeParse(raw);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error.issues), values };
  const limit = hitRateLimit(await clientKey('register'), 5, 60 * 60_000);
  if (!limit.ok) return { error: 'Too many sign-up attempts from this network. Please try again later.', values };

  const supabase = await createClient();
  const tz = parsed.data.timezone && isValidTimeZone(parsed.data.timezone) ? parsed.data.timezone : 'UTC';
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${getSiteUrl()}/auth/callback?next=/dashboard`,
      data: { display_name: parsed.data.display_name, timezone: tz },
    },
  });
  if (error) {
    if (error.code === 'weak_password') return { fieldErrors: { password: 'Choose a stronger password' }, values };
    if (error.code === 'over_email_send_rate_limit') return { error: 'Too many emails sent. Please wait a few minutes and try again.', values };
    if (error.code === 'user_already_exists') {
      // Same response as success: never reveal whether an email is registered.
      return { success: parsed.data.email };
    }
    console.error('signUp failed', error.code, error.message);
    return { error: 'We could not create your account. Please try again.', values };
  }
  if (data.session) redirect('/dashboard'); // email confirmation disabled in this project
  return { success: parsed.data.email };
}

export async function resendVerification(_: AuthState, form: FormData): Promise<AuthState> {
  if (!getSupabaseConfig()) return notConfigured();
  const parsed = forgotSchema.safeParse({ email: form.get('email') });
  if (!parsed.success) return { error: 'Enter a valid email address' };
  const limit = hitRateLimit(await clientKey('resend'), 3, 60 * 60_000);
  if (!limit.ok) return { error: 'Please wait before requesting another email.' };
  const supabase = await createClient();
  await supabase.auth.resend({ type: 'signup', email: parsed.data.email, options: { emailRedirectTo: `${getSiteUrl()}/auth/callback?next=/dashboard` } });
  return { success: 'If that account is waiting for verification, a new link is on its way.' };
}

export async function requestPasswordReset(_: AuthState, form: FormData): Promise<AuthState> {
  if (!getSupabaseConfig()) return notConfigured();
  const parsed = forgotSchema.safeParse({ email: form.get('email') });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error.issues) };
  const limit = hitRateLimit(await clientKey('forgot'), 5, 60 * 60_000);
  if (!limit.ok) return { error: 'Too many requests. Please try again later.' };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, { redirectTo: `${getSiteUrl()}/auth/callback?next=/reset-password` });
  if (error && error.code !== 'user_not_found') console.error('reset request failed', error.code);
  // Always the same message, so the form can't be used to discover accounts.
  return { success: 'If an account exists for that email, we sent a link to reset your password.' };
}

export async function updatePassword(_: AuthState, form: FormData): Promise<AuthState> {
  if (!getSupabaseConfig()) return notConfigured();
  const parsed = resetSchema.safeParse({ password: form.get('password'), confirm: form.get('confirm') });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error.issues) };
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: 'Your reset link has expired. Request a new one.' };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === 'same_password') return { fieldErrors: { password: 'Choose a password you have not used before' } };
    return { error: 'Could not update your password. Request a new reset link and try again.' };
  }
  redirect('/dashboard?password=updated');
}
