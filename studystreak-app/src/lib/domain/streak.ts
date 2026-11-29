import { addDays } from './dates';

/**
 * Streak from a set of active day keys. A streak stays alive if the last active day is today or
 * yesterday (you haven't missed today yet). Mirrors public.streak_for in the database.
 */
export function computeStreak(activeDays: Iterable<string>, todayKey: string): { current: number; longest: number } {
  const days = new Set(activeDays);
  if (days.size === 0) return { current: 0, longest: 0 };

  let current = 0;
  let cursor = days.has(todayKey) ? todayKey : addDays(todayKey, -1);
  while (days.has(cursor)) {
    current += 1;
    cursor = addDays(cursor, -1);
  }

  const sorted = [...days].sort();
  let longest = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of sorted) {
    run = prev !== null && addDays(prev, 1) === d ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }
  return { current, longest };
}
