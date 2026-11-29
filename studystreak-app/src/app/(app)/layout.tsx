import { AppShell } from '@/components/app/shell';
import { TimeZoneProvider } from '@/lib/client/time';
import { ConfigNotice } from '@/components/app/config-notice';
import { getSupabaseConfig } from '@/lib/env';
import { requireUser } from '@/lib/data';
import { levelForXp } from '@/lib/domain/levels';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!getSupabaseConfig()) return <ConfigNotice />;
  const { profile, user } = await requireUser();
  return (
    <AppShell name={profile.display_name || user.email?.split('@')[0] || 'Student'} level={levelForXp(profile.xp)}>
      <TimeZoneProvider timeZone={profile.timezone}>{children}</TimeZoneProvider>
    </AppShell>
  );
}
