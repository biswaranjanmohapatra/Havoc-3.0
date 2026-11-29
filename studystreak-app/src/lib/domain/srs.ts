/**
 * SM-2 spaced repetition. The database function public.review_flashcard is authoritative; this
 * mirror powers the "next review in …" hints on the grade buttons and is tested against it.
 */
export type Grade = 1 | 3 | 4 | 5; // again | hard | good | easy

export const GRADES: { grade: Grade; label: string }[] = [
  { grade: 1, label: 'Again' },
  { grade: 3, label: 'Hard' },
  { grade: 4, label: 'Good' },
  { grade: 5, label: 'Easy' },
];

export interface CardState {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
}

export function nextEase(ease: number, quality: number): number {
  const q = 5 - quality;
  const ef = ease + (0.1 - q * (0.08 + q * 0.02));
  return Math.round(Math.min(3.5, Math.max(1.3, ef)) * 100) / 100;
}

export function review(state: CardState, quality: number): CardState & { dueInMinutes: number } {
  if (quality < 0 || quality > 5) throw new RangeError('quality must be between 0 and 5');
  const easeFactor = nextEase(state.easeFactor, quality);
  if (quality < 3) {
    return { easeFactor, intervalDays: 0, repetitions: 0, dueInMinutes: 10 };
  }
  const repetitions = state.repetitions + 1;
  const intervalDays =
    repetitions === 1 ? 1 : repetitions === 2 ? 6 : Math.min(3650, Math.max(1, Math.round(state.intervalDays * easeFactor)));
  return { easeFactor, intervalDays, repetitions, dueInMinutes: intervalDays * 1440 };
}

export function describeInterval(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const days = Math.round(minutes / 1440);
  if (days < 30) return `${days}d`;
  if (days < 365) return `${Math.round(days / 30)}mo`;
  return `${(days / 365).toFixed(1)}y`;
}
