import type { Metadata } from 'next';
import { getSubjects, requireUser } from '@/lib/data';
import { addDays, startOfWeekKey } from '@/lib/domain/dates';
import type { PlannerBlock } from '@/lib/domain/planner';
import { PlannerView } from '@/features/planner/planner-view';

export const metadata: Metadata = { title: 'Study Planner' };

export default async function PlannerPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const { week } = await searchParams;
  const { supabase, profile, today } = await requireUser();
  const weekStart = startOfWeekKey(week && /^\d{4}-\d{2}-\d{2}$/.test(week) && !Number.isNaN(Date.parse(week)) ? week : today);
  // A day of margin either side covers every time zone.
  const from = new Date(Date.parse(`${addDays(weekStart, -1)}T00:00:00Z`)).toISOString();
  const to = new Date(Date.parse(`${addDays(weekStart, 8)}T00:00:00Z`)).toISOString();
  const [subjects, blocks, exams, tasks] = await Promise.all([
    getSubjects(),
    supabase.from('planner_blocks').select('*').or(`recurrence.neq.none,and(starts_at.gte.${from},starts_at.lt.${to})`).limit(1000),
    supabase.from('exams').select('*').gte('exam_date', addDays(today, -1)).order('exam_date'),
    supabase.from('study_tasks').select('id, title').neq('status', 'done').order('due_at', { nullsFirst: false }).limit(200),
  ]);
  return (
    <PlannerView
      blocks={(blocks.data ?? []) as PlannerBlock[]}
      exams={exams.data ?? []}
      subjects={subjects}
      tasks={tasks.data ?? []}
      weekStart={weekStart}
      today={today}
      timeZone={profile.timezone}
    />
  );
}
