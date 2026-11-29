import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getSubjects, requireUser } from '@/lib/data';
import { TaskBoard } from '@/features/tasks/task-board';
import type { Task } from '@/features/tasks/task-form';

export const metadata: Metadata = { title: 'My Tasks' };

export default async function TasksPage() {
  const { supabase } = await requireUser();
  const [subjects, { data }] = await Promise.all([getSubjects(), supabase.from('study_tasks').select('*').order('due_at', { ascending: true, nullsFirst: false }).limit(1000)]);
  return (
    <Suspense>
      <TaskBoard tasks={(data ?? []) as Task[]} subjects={subjects} />
    </Suspense>
  );
}
