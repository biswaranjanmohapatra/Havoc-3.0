import { unwrap, withApi } from '@/lib/api/handler';
import { addDays, dayKey, tzOffsetMinutes, zonedToIso } from '@/lib/domain/dates';
import { userTimeZone } from '@/lib/api/user-tz';
import { scheduleTasks, type Priority } from '@/lib/domain/scheduler';
import { autoSchedule } from '@/lib/validation';

/**
 * Smart scheduling: places open tasks into free time before their deadlines.
 * Replaces task blocks it previously created in the future, so it can be re-run safely.
 */
export const POST = withApi({ schema: autoSchedule, rateLimit: { bucket: 'auto_schedule', max: 20, windowSeconds: 600 } }, async ({ supabase, user, body }) => {
  const tz = await userTimeZone(supabase, user.id);
  const now = new Date();
  const today = dayKey(now, tz);
  const horizonEnd = zonedToIso(addDays(today, body.horizon_days), 0, tz);

  unwrap(await supabase.from('planner_blocks').delete().not('task_id', 'is', null).eq('kind', 'study').eq('recurrence', 'none').gte('starts_at', now.toISOString()));

  const tasks = unwrap(await supabase.from('study_tasks').select('id, title, priority, due_at, estimated_minutes, subject_id').neq('status', 'done').limit(300));
  const existing = unwrap(await supabase.from('planner_blocks').select('starts_at, duration_minutes').eq('recurrence', 'none').gte('starts_at', now.toISOString()).lt('starts_at', horizonEnd));

  const booked: Record<string, number> = {};
  for (const b of existing ?? []) {
    const k = dayKey(new Date(b.starts_at), tz);
    booked[k] = (booked[k] ?? 0) + b.duration_minutes;
  }
  // Today: don't schedule into time that has already passed.
  const nowMinute = Math.round(((now.getTime() + tzOffsetMinutes(now, tz) * 60_000) % 86_400_000) / 60_000);
  const startToday = Math.max(body.start_minute, nowMinute + 5);
  booked[today] = (booked[today] ?? 0) + Math.max(0, startToday - body.start_minute);

  const result = scheduleTasks(
    (tasks ?? []).map((t) => ({
      id: t.id,
      title: t.title,
      priority: t.priority as Priority,
      dueDay: t.due_at ? dayKey(new Date(t.due_at), tz) : null,
      estimatedMinutes: t.estimated_minutes,
      subjectId: t.subject_id,
    })),
    { minutesPerWeekday: body.minutes_per_weekday, startMinute: body.start_minute, maxBlockMinutes: body.max_block_minutes, breakMinutes: body.break_minutes, booked },
    today,
    body.horizon_days,
  );

  if (result.blocks.length > 0) {
    unwrap(
      await supabase.from('planner_blocks').insert(
        result.blocks.map((b) => ({
          user_id: user.id,
          task_id: b.taskId,
          subject_id: b.subjectId,
          title: b.title.slice(0, 120),
          kind: 'study',
          starts_at: zonedToIso(b.day, b.startMinute, tz),
          duration_minutes: b.durationMinutes,
        })),
      ),
    );
  }
  return { scheduled: result.blocks.length, unscheduled: result.unscheduled };
});
