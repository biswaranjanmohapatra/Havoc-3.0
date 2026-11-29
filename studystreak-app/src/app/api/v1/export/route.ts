import { ApiError, unwrap, withApi } from '@/lib/api/handler';
import { toCsv } from '@/lib/domain/csv';

const DATASETS = {
  sessions: { table: 'study_sessions', columns: ['started_at', 'duration_minutes', 'kind', 'subject', 'notes'] },
  tasks: { table: 'study_tasks', columns: ['title', 'subject', 'priority', 'status', 'due_at', 'completed_at', 'estimated_minutes'] },
  habits: { table: 'habit_completions', columns: ['habit', 'completed_on'] },
} as const;

/** Exports the user's own data as CSV (per dataset) or a full JSON backup. */
export const GET = withApi({ rateLimit: { bucket: 'export', max: 30, windowSeconds: 3600 } }, async ({ supabase, req }) => {
  const format = req.nextUrl.searchParams.get('format') ?? 'csv';
  const dataset = req.nextUrl.searchParams.get('dataset') ?? 'sessions';
  const stamp = new Date().toISOString().slice(0, 10);

  if (format === 'json') {
    const tables = ['profiles', 'subjects', 'study_tasks', 'study_sessions', 'exams', 'planner_blocks', 'study_habits', 'habit_completions', 'study_notes', 'flashcards', 'quiz_attempts', 'xp_events', 'user_achievements'];
    const out: Record<string, unknown> = { exported_at: new Date().toISOString() };
    for (const t of tables) out[t] = unwrap(await supabase.from(t).select('*').limit(10000));
    return new Response(JSON.stringify(out, null, 2), {
      headers: { 'Content-Type': 'application/json', 'Content-Disposition': `attachment; filename="studystreak-backup-${stamp}.json"`, 'Cache-Control': 'no-store' },
    });
  }
  if (format !== 'csv' || !Object.hasOwn(DATASETS, dataset)) throw new ApiError(422, 'Unknown export');

  let rows: unknown[][] = [];
  if (dataset === 'sessions') {
    const data = unwrap(await supabase.from('study_sessions').select('started_at, duration_minutes, kind, notes, subjects(name)').order('started_at', { ascending: false }).limit(10000));
    rows = ((data ?? []) as unknown as { started_at: string; duration_minutes: number; kind: string; notes: string; subjects: { name: string } | null }[]).map((s) => [s.started_at, s.duration_minutes, s.kind, s.subjects?.name ?? '', s.notes]);
  } else if (dataset === 'tasks') {
    const data = unwrap(await supabase.from('study_tasks').select('title, priority, status, due_at, completed_at, estimated_minutes, subjects(name)').order('created_at', { ascending: false }).limit(10000));
    rows = ((data ?? []) as unknown as { title: string; priority: string; status: string; due_at: string | null; completed_at: string | null; estimated_minutes: number | null; subjects: { name: string } | null }[]).map((t) => [t.title, t.subjects?.name ?? '', t.priority, t.status, t.due_at, t.completed_at, t.estimated_minutes]);
  } else {
    const data = unwrap(await supabase.from('habit_completions').select('completed_on, study_habits(name)').order('completed_on', { ascending: false }).limit(10000));
    rows = ((data ?? []) as unknown as { completed_on: string; study_habits: { name: string } | null }[]).map((h) => [h.study_habits?.name ?? '', h.completed_on]);
  }
  const csv = toCsv([...DATASETS[dataset as keyof typeof DATASETS].columns], rows);
  return new Response(csv, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="studystreak-${dataset}-${stamp}.csv"`, 'Cache-Control': 'no-store' },
  });
});
