import type { Metadata } from 'next';
import { requireUser } from '@/lib/data';
import { GroupsView } from '@/features/social/groups';

export const metadata: Metadata = { title: 'Study Groups' };

export default async function GroupsPage() {
  const { supabase, user, profile } = await requireUser();
  const [memberships, publicGroups, buddies] = await Promise.all([
    supabase.from('group_members').select('role, study_groups(id, name, description, is_public, weekly_goal_minutes)').eq('user_id', user.id),
    supabase.from('study_groups').select('id, name, description, is_public, weekly_goal_minutes').eq('is_public', true).order('created_at', { ascending: false }).limit(30),
    supabase.rpc('get_buddies'),
  ]);
  type G = { id: string; name: string; description: string; is_public: boolean; weekly_goal_minutes: number };
  const mine = (memberships.data ?? []).flatMap((m) => {
    const g = m.study_groups as unknown as G | null;
    return g ? [{ ...g, role: m.role as string }] : [];
  });
  const mineIds = new Set(mine.map((g) => g.id));
  return <GroupsView mine={mine} discover={(publicGroups.data ?? []).filter((g) => !mineIds.has(g.id))} buddies={buddies.data ?? []} hasUsername={!!profile.username} />;
}
