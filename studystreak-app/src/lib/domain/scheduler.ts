import { addDays, diffDays, weekdayIndex } from './dates';

export type Priority = 'low' | 'medium' | 'high' | 'urgent';

export const PRIORITY_WEIGHT: Record<Priority, number> = { urgent: 4, high: 3, medium: 2, low: 1 };

export interface SchedulableTask {
  id: string;
  title: string;
  priority: Priority;
  /** Day key of the deadline (inclusive), or null if no deadline. */
  dueDay: string | null;
  estimatedMinutes: number | null;
  subjectId?: string | null;
}

export interface Availability {
  /** Minutes available per weekday, Monday first (7 entries). */
  minutesPerWeekday: number[];
  /** Minutes after midnight when study starts each day. */
  startMinute: number;
  /** Longest single block; longer tasks are split. */
  maxBlockMinutes: number;
  breakMinutes: number;
  /** Minutes already booked per day key (existing planner blocks). */
  booked?: Record<string, number>;
}

export interface PlannedBlock {
  taskId: string;
  title: string;
  subjectId: string | null;
  day: string;
  startMinute: number;
  durationMinutes: number;
}

export interface ScheduleResult {
  blocks: PlannedBlock[];
  unscheduled: { taskId: string; title: string; remainingMinutes: number; reason: string }[];
}

const DEFAULT_ESTIMATE = 30;

/**
 * Smart scheduling: earliest deadline first, ties broken by priority, then by size.
 * Tasks are split into blocks no longer than maxBlockMinutes, placed only on days before their
 * deadline, with breaks between blocks. Tasks that cannot fit are reported, not silently dropped.
 */
export function scheduleTasks(tasks: SchedulableTask[], availability: Availability, today: string, horizonDays = 14): ScheduleResult {
  if (availability.minutesPerWeekday.length !== 7) throw new Error('minutesPerWeekday must have 7 entries');
  const capacity = new Map<string, number>();
  const cursor = new Map<string, number>();
  for (let i = 0; i < horizonDays; i++) {
    const day = addDays(today, i);
    const booked = availability.booked?.[day] ?? 0;
    capacity.set(day, Math.max(0, (availability.minutesPerWeekday[weekdayIndex(day)] ?? 0) - booked));
    cursor.set(day, availability.startMinute + booked);
  }

  const ordered = [...tasks].sort((a, b) => {
    if (a.dueDay !== b.dueDay) {
      if (a.dueDay === null) return 1;
      if (b.dueDay === null) return -1;
      return a.dueDay < b.dueDay ? -1 : 1;
    }
    const p = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
    if (p !== 0) return p;
    return (b.estimatedMinutes ?? DEFAULT_ESTIMATE) - (a.estimatedMinutes ?? DEFAULT_ESTIMATE);
  });

  const blocks: PlannedBlock[] = [];
  const unscheduled: ScheduleResult['unscheduled'] = [];

  for (const task of ordered) {
    let remaining = Math.max(5, task.estimatedMinutes ?? DEFAULT_ESTIMATE);
    if (task.dueDay !== null && diffDays(task.dueDay, today) < 0) {
      unscheduled.push({ taskId: task.id, title: task.title, remainingMinutes: remaining, reason: 'Deadline has passed' });
      continue;
    }
    const lastDayIndex = task.dueDay === null ? horizonDays - 1 : Math.min(horizonDays - 1, diffDays(task.dueDay, today));
    for (let i = 0; i <= lastDayIndex && remaining > 0; i++) {
      const day = addDays(today, i);
      let free = capacity.get(day) ?? 0;
      while (free >= 10 && remaining > 0) {
        const duration = Math.min(remaining, availability.maxBlockMinutes, free);
        const start = cursor.get(day)!;
        blocks.push({ taskId: task.id, title: task.title, subjectId: task.subjectId ?? null, day, startMinute: start, durationMinutes: duration });
        remaining -= duration;
        free -= duration + availability.breakMinutes;
        cursor.set(day, start + duration + availability.breakMinutes);
      }
      capacity.set(day, Math.max(0, free));
    }
    if (remaining > 0) {
      unscheduled.push({
        taskId: task.id,
        title: task.title,
        remainingMinutes: remaining,
        reason: task.dueDay ? 'Not enough free time before the deadline' : 'Not enough free time in the planning window',
      });
    }
  }

  blocks.sort((a, b) => (a.day === b.day ? a.startMinute - b.startMinute : a.day < b.day ? -1 : 1));
  return { blocks, unscheduled };
}
