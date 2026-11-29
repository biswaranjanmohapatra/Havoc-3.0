import type { Metadata } from 'next';
import { getSubjects, requireUser } from '@/lib/data';
import { requestTime } from '@/lib/time';
import { AnalyticsView } from '@/features/analytics/analytics-view';
import type { SessionLite } from '@/lib/domain/analytics';

export const metadata: Metadata = { title: 'Study Analytics' };

export default async function AnalyticsPage() {
  const { supabase, profile, today } = await requireUser();
  const t = requestTime();
  const since = t.daysAgoIso(372);
  const [subjects, sessions, tasks, quizzes, stats] = await Promise.all([
    getSubjects(),
    supabase.from('study_sessions').select('started_at, duration_minutes, subject_id, kind').gte('started_at', since).order('started_at').limit(10000),
    supabase.from('study_tasks').select('status, due_at, created_at').limit(5000),
    supabase.from('quiz_attempts').select('total, correct').gte('created_at', t.daysAgoIso(90)),
    supabase.rpc('get_my_stats'),
  ]);
  const s = (stats.data ?? {}) as Record<string, number>;
  return (
    <AnalyticsView
      sessions={(sessions.data ?? []) as SessionLite[]}
      subjects={subjects}
      tasks={tasks.data ?? []}
      quizzes={quizzes.data ?? []}
      timeZone={profile.timezone}
      today={today}
      streak={{ current: s.streak_days ?? 0, longest: s.longest_streak ?? 0 }}
    />
  );
}
