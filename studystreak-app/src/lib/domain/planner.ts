import { addDays, dayKey, weekdayIndex } from './dates';

export interface PlannerBlock {
  id: string;
  title: string;
  kind: 'study' | 'revision' | 'practice' | 'break';
  starts_at: string;
  duration_minutes: number;
  recurrence: 'none' | 'daily' | 'weekdays' | 'weekly';
  completed_dates: string[];
  subject_id: string | null;
  task_id: string | null;
  exam_id: string | null;
}

export interface Occurrence {
  block: PlannerBlock;
  day: string;
  minuteOfDay: number;
  completed: boolean;
}

export function minuteOfDayIn(iso: string, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso));
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  return h * 60 + m;
}

/** Expands one-off and recurring blocks into occurrences for each day in [start, start + days). */
export function expandBlocks(blocks: PlannerBlock[], startDay: string, days: number, timeZone: string): Occurrence[] {
  const out: Occurrence[] = [];
  for (const block of blocks) {
    const firstDay = dayKey(new Date(block.starts_at), timeZone);
    const minute = minuteOfDayIn(block.starts_at, timeZone);
    for (let i = 0; i < days; i++) {
      const day = addDays(startDay, i);
      if (day < firstDay) continue;
      const wd = weekdayIndex(day);
      const occurs =
        block.recurrence === 'none' ? day === firstDay
        : block.recurrence === 'daily' ? true
        : block.recurrence === 'weekdays' ? wd < 5
        : wd === weekdayIndex(firstDay);
      if (occurs) out.push({ block, day, minuteOfDay: minute, completed: block.completed_dates.includes(day) });
    }
  }
  return out.sort((a, b) => (a.day === b.day ? a.minuteOfDay - b.minuteOfDay : a.day < b.day ? -1 : 1));
}

export function formatMinuteOfDay(m: number): string {
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
