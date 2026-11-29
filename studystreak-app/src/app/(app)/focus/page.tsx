import type { Metadata } from 'next';
import { getSubjects, requireUser } from '@/lib/data';
import { dayKey } from '@/lib/domain/dates';
import { FocusRoom } from '@/features/focus/focus-room';
import { ClientOnly } from '@/components/app/client-only';
import { Skeleton } from '@/components/ui';

export const metadata: Metadata = { title: 'Focus Room' };

export default async function FocusPage() {
  const { supabase, profile, today } = await requireUser();
  const [subjects, sessionsRes, tasksRes] = await Promise.all([
    getSubjects(),
    supabase.from('study_sessions').select('id, started_at, duration_minutes, kind, subject_id, notes').order('started_at', { ascending: false }).limit(30),
    supabase.from('study_tasks').select('id, title, subject_id').neq('status', 'done').order('due_at', { nullsFirst: false }).limit(100),
  ]);
  const sessions = sessionsRes.data ?? [];
  const todays = sessions.filter((s) => dayKey(new Date(s.started_at), profile.timezone) === today);
  return (
    <ClientOnly fallback={<Skeleton className="h-[600px]" />}>
    <FocusRoom
      defaults={{ focus: profile.focus_minutes, short: profile.short_break_minutes, long: profile.long_break_minutes }}
      subjects={subjects}
      tasks={tasksRes.data ?? []}
      sessions={sessions}
      todayFocusCount={todays.filter((s) => s.kind === 'focus').length}
      todayMinutes={todays.reduce((m, s) => m + s.duration_minutes, 0)}
      target={profile.daily_focus_target}
    />
    </ClientOnly>
  );
}
