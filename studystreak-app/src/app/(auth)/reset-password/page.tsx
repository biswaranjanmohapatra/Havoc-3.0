import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAuthenticatedUser } from '@/lib/supabase/server';
import { ResetForm } from '../forms';

export const metadata: Metadata = { title: 'Set a new password' };
export default async function ResetPage() {
  // Reachable only with the session created by a recovery link.
  if (!(await getAuthenticatedUser())) redirect('/login?error=link_invalid');
  return <ResetForm />;
}
