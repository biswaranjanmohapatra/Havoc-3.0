import type { Metadata } from 'next';
import { requireUser } from '@/lib/data';
import { Settings } from '@/features/account/settings';

export const metadata: Metadata = { title: 'Settings' };

export default async function SettingsPage() {
  const { profile, user } = await requireUser();
  return <Settings prefs={profile} email={user.email ?? ''} />;
}
