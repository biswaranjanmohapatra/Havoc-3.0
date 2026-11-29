/** Mirrors public.level_for_xp: total XP to reach level L is 50·L·(L−1). */
export function levelForXp(xp: number): number {
  return Math.max(1, Math.floor((1 + Math.sqrt(1 + Math.max(0, xp) / 12.5)) / 2));
}

export function xpForLevel(level: number): number {
  return 50 * level * (level - 1);
}

export function levelProgress(xp: number): { level: number; current: number; needed: number; ratio: number } {
  const level = levelForXp(xp);
  const base = xpForLevel(level);
  const next = xpForLevel(level + 1);
  const current = Math.max(0, xp - base);
  const needed = next - base;
  return { level, current, needed, ratio: needed === 0 ? 0 : current / needed };
}
