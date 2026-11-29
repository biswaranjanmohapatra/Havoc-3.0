'use server';
import { z } from 'zod';
import { getAuthenticatedUser } from '@/lib/supabase/server';
import { hitRateLimit } from '@/lib/rate-limit';
import { password } from '@/lib/auth-schemas';

const schema = z.object({ current: z.string().min(1).max(72), next: password, confirm: z.string() }).refine((v) => v.next === v.confirm, { message: 'Passwords do not match', path: ['confirm'] });

/** Changes the password after re-verifying the current one. */
export async function changePassword(_: { error?: string; success?: string }, form: FormData): Promise<{ error?: string; success?: string }> {
  const auth = await getAuthenticatedUser();
  if (!auth?.user.email) return { error: 'Please sign in again.' };
  const parsed = schema.safeParse({ current: form.get('current'), next: form.get('next'), confirm: form.get('confirm') });
  if (!parsed.success) return { error: parsed.error.issues[0]!.message };
  if (!hitRateLimit(`pw:${auth.user.id}`, 5, 15 * 60_000).ok) return { error: 'Too many attempts. Try again later.' };
  const { error: reauth } = await auth.supabase.auth.signInWithPassword({ email: auth.user.email, password: parsed.data.current });
  if (reauth) return { error: 'Your current password is incorrect.' };
  const { error } = await auth.supabase.auth.updateUser({ password: parsed.data.next });
  if (error) return { error: error.code === 'same_password' ? 'Choose a password you have not used before.' : 'Could not update your password.' };
  return { success: 'Password updated.' };
}
