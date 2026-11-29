import type { Metadata } from 'next';
import { getSubjects, requireUser } from '@/lib/data';
import { NotesWorkspace, type Note } from '@/features/notes/notes-workspace';

export const metadata: Metadata = { title: 'Notes' };

export default async function NotesPage() {
  const { supabase } = await requireUser();
  const [subjects, notes] = await Promise.all([getSubjects(), supabase.from('study_notes').select('*').order('updated_at', { ascending: false }).limit(500)]);
  return <NotesWorkspace notes={(notes.data ?? []) as Note[]} subjects={subjects} />;
}
