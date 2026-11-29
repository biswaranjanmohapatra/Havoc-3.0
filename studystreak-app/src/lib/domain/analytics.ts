import { addDays, dayKey, rangeKeys, startOfWeekKey } from './dates';

export interface SessionLite {
  started_at: string;
  duration_minutes: number;
  subject_id: string | null;
  kind: 'focus' | 'manual';
}

export interface SubjectLite {
  id: string;
  name: string;
  color: string;
}

export function dailySeries(sessions: SessionLite[], tz: string, today: string, days: number) {
  const keys = rangeKeys(addDays(today, -(days - 1)), days);
  const totals = new Map(keys.map((k) => [k, 0]));
  for (const s of sessions) {
    const k = dayKey(new Date(s.started_at), tz);
    if (totals.has(k)) totals.set(k, totals.get(k)! + s.duration_minutes);
  }
  return keys.map((k) => ({ key: k, label: k.slice(5), minutes: totals.get(k)! }));
}

export function weeklySeries(sessions: SessionLite[], tz: string, today: string, weeks: number) {
  const thisWeek = startOfWeekKey(today);
  const keys = Array.from({ length: weeks }, (_, i) => addDays(thisWeek, -7 * (weeks - 1 - i)));
  const totals = new Map(keys.map((k) => [k, 0]));
  for (const s of sessions) {
    const k = startOfWeekKey(dayKey(new Date(s.started_at), tz));
    if (totals.has(k)) totals.set(k, totals.get(k)! + s.duration_minutes);
  }
  return keys.map((k) => ({ key: k, label: k.slice(5), minutes: totals.get(k)! }));
}

export function monthlySeries(sessions: SessionLite[], tz: string, today: string, months: number) {
  const [y, m] = today.split('-').map(Number) as [number, number];
  const keys = Array.from({ length: months }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (months - 1 - i), 1));
    return d.toISOString().slice(0, 7);
  });
  const totals = new Map(keys.map((k) => [k, 0]));
  for (const s of sessions) {
    const k = dayKey(new Date(s.started_at), tz).slice(0, 7);
    if (totals.has(k)) totals.set(k, totals.get(k)! + s.duration_minutes);
  }
  return keys.map((k) => ({ key: k, label: k, minutes: totals.get(k)! }));
}

export function subjectBreakdown(sessions: SessionLite[], subjects: SubjectLite[]) {
  const byId = new Map(subjects.map((s) => [s.id, s]));
  const totals = new Map<string, number>();
  for (const s of sessions) {
    const id = s.subject_id && byId.has(s.subject_id) ? s.subject_id : 'none';
    totals.set(id, (totals.get(id) ?? 0) + s.duration_minutes);
  }
  return [...totals.entries()]
    .map(([id, minutes]) => ({
      id,
      name: id === 'none' ? 'No subject' : byId.get(id)!.name,
      color: id === 'none' ? '#94a3b8' : byId.get(id)!.color,
      minutes,
    }))
    .sort((a, b) => b.minutes - a.minutes);
}

/** Minutes studied by hour of day (local time) — shows when the user is most productive. */
export function hourOfDayProfile(sessions: SessionLite[], tz: string) {
  const hours = Array.from({ length: 24 }, (_, h) => ({ hour: h, label: `${String(h).padStart(2, '0')}:00`, minutes: 0 }));
  const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' });
  for (const s of sessions) {
    const h = Number(fmt.format(new Date(s.started_at)));
    if (h >= 0 && h < 24) hours[h]!.minutes += s.duration_minutes;
  }
  return hours;
}

export function completionRate(tasks: { status: string; due_at: string | null }[], now = new Date()) {
  const total = tasks.length;
  const done = tasks.filter((t) => t.status === 'done').length;
  const overdue = tasks.filter((t) => t.status !== 'done' && t.due_at && new Date(t.due_at) < now).length;
  return { total, done, overdue, rate: total === 0 ? 0 : done / total };
}
