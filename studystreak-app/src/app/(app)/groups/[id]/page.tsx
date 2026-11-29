import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/data';
import { GroupDetail } from '@/features/social/group-detail';

export const metadata: Metadata = { title: 'Study Group' };

export default async function GroupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, user } = await requireUser();
  const [{ data: group }, overview, challenges] = await Promise.all([
    supabase.from('study_groups').select('id, name, description, invite_code, weekly_goal_minutes, is_public, owner_id').eq('id', id).maybeSingle(),
    supabase.rpc('get_group_overview', { p_group: id }),
    supabase.from('challenges').select('id, title, metric, target, ends_at').eq('group_id', id).gt('ends_at', new Date().toISOString()).order('ends_at'),
  ]);
  if (!group || overview.error) notFound(); // not found, or not a member
  return <GroupDetail group={group} members={overview.data ?? []} isOwner={group.owner_id === user.id} challenges={challenges.data ?? []} />;
}
