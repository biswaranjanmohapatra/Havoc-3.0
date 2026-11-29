import type { Metadata } from 'next';
import { requireUser } from '@/lib/data';
import { Leaderboard } from '@/features/social/leaderboard';

export const metadata: Metadata = { title: 'Leaderboard' };

export default async function LeaderboardPage() {
  const { supabase, profile } = await requireUser();
  const [week, all] = await Promise.all([supabase.rpc('get_leaderboard', { p_scope: 'week', p_limit: 50 }), supabase.rpc('get_leaderboard', { p_scope: 'all', p_limit: 50 })]);
  return <Leaderboard week={week.data ?? []} all={all.data ?? []} visible={profile.show_on_leaderboard} />;
}
