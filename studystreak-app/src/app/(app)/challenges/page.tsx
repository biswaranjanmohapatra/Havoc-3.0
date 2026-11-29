import type { Metadata } from 'next';
import { requireUser } from '@/lib/data';
import { Challenges } from '@/features/social/challenges';

export const metadata: Metadata = { title: 'Challenges' };

export default async function ChallengesPage() {
  const { supabase } = await requireUser();
  const { data } = await supabase.rpc('get_challenges');
  return <Challenges challenges={data ?? []} />;
}
