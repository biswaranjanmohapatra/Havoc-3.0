import type { Metadata } from 'next';
import { getSubjects, requireUser } from '@/lib/data';
import { FlashcardsHub, type Card_ } from '@/features/flashcards/flashcards-hub';

export const metadata: Metadata = { title: 'Flashcards' };

export default async function FlashcardsPage() {
  const { supabase } = await requireUser();
  const [subjects, cards] = await Promise.all([getSubjects(), supabase.from('flashcards').select('*').order('due_at').limit(3000)]);
  return <FlashcardsHub cards={(cards.data ?? []) as Card_[]} subjects={subjects} />;
}
