'use client';
import { useMemo, useState } from 'react';
import { Archive, ArchiveRestore, Check, Flame, Pencil, Plus, Repeat, Trophy } from 'lucide-react';
import { Button, Card, CardHeader, ColorPicker, EmptyState, Field, Input, Modal, PageHeader, ProgressBar, Select, StatCard } from '@/components/ui';
import { DynamicIcon, HABIT_ICONS } from '@/components/icons';
import { cn, SUBJECT_COLORS } from '@/lib/cn';
import { addDays } from '@/lib/domain/dates';
import { computeStreak } from '@/lib/domain/streak';
import { DeleteButton, useApi } from '../shared';
import { formatDayKey } from '@/lib/client/time';
import { plural } from '@/lib/plural';

type Habit = { id: string; name: string; icon: string; color: string; target_days_per_week: number; archived: boolean; created_at: string };
type Achievement = { id: string; code: string; name: string; description: string; icon: string; earned_at: string | null };

function HabitForm({ open, onClose, habit }: { open: boolean; onClose: () => void; habit: Habit | null }) {
  const { run, busy } = useApi();
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('target');
  const [color, setColor] = useState(SUBJECT_COLORS[2]!);
  const [target, setTarget] = useState(7);
  const [last, setLast] = useState<Habit | null | undefined>(undefined);
  if (open && last !== habit) {
    setLast(habit);
    setName(habit?.name ?? '');
    setIcon(habit?.icon ?? 'target');
    setColor(habit?.color ?? SUBJECT_COLORS[2]!);
    setTarget(habit?.target_days_per_week ?? 7);
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = { name, icon, color, target_days_per_week: target };
    const ok = habit ? await run(`/api/v1/habits/${habit.id}`, { method: 'PATCH', body }, { success: 'Habit updated' }) : await run('/api/v1/habits', { body }, { success: 'Habit added' });
    if (ok) { setLast(undefined); onClose(); }
  }
  return (
    <Modal open={open} onClose={() => { setLast(undefined); onClose(); }} title={habit ? 'Edit habit' : 'New habit'}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" form="habit-form" loading={busy} disabled={!name.trim()}>{habit ? 'Save' : 'Add habit'}</Button></>}>
      <form id="habit-form" onSubmit={submit} className="space-y-4">
        <Field label="Habit" htmlFor="h-name"><Input id="h-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="e.g. Review flashcards" autoFocus /></Field>
        <Field label="Target" htmlFor="h-target">
          <Select id="h-target" value={target} onChange={(e) => setTarget(Number(e.target.value))}>
            {[7, 6, 5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n === 7 ? 'Every day' : `${n} days a week`}</option>)}
          </Select>
        </Field>
        <div>
          <p className="mb-2 text-sm font-medium">Icon</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Icon">
            {HABIT_ICONS.map((i) => (
              <button key={i} type="button" role="radio" aria-checked={icon === i} aria-label={i} onClick={() => setIcon(i)} className={cn('grid size-10 place-items-center rounded-xl border', icon === i ? 'border-primary bg-primary-soft text-primary' : 'border-line text-muted hover:bg-surface-2')}>
                <DynamicIcon name={i} className="size-5" />
              </button>
            ))}
          </div>
        </div>
        <div><p className="mb-2 text-sm font-medium">Colour</p><ColorPicker value={color} onChange={setColor} /></div>
      </form>
    </Modal>
  );
}

export function HabitTracker({ habits, completions, today, achievements }: { habits: Habit[]; completions: { habit_id: string; completed_on: string }[]; today: string; achievements: Achievement[] }) {
  const { run } = useApi();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Habit | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [pending, setPending] = useState<Set<string>>(new Set());

  const byHabit = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const c of completions) m.set(c.habit_id, (m.get(c.habit_id) ?? new Set()).add(c.completed_on));
    return m;
  }, [completions]);
  const active = habits.filter((h) => !h.archived);
  const archived = habits.filter((h) => h.archived);
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const doneToday = active.filter((h) => byHabit.get(h.id)?.has(today)).length;
  const weekPossible = active.reduce((s, h) => s + h.target_days_per_week, 0);
  const weekDone = active.reduce((s, h) => s + last7.filter((d) => byHabit.get(h.id)?.has(d)).length, 0);
  const bestStreak = Math.max(0, ...active.map((h) => computeStreak(byHabit.get(h.id) ?? [], today).current));

  async function toggle(habitId: string, date: string) {
    const key = `${habitId}:${date}`;
    setPending((p) => new Set(p).add(key));
    await run(`/api/v1/habits/${habitId}/toggle`, { body: { date } });
    setPending((p) => { const n = new Set(p); n.delete(key); return n; });
  }

  return (
    <div>
      <PageHeader title="Habit Tracker" description="Small daily wins, tracked." actions={<Button onClick={() => { setEditing(null); setFormOpen(true); }}><Plus className="size-4" /> New habit</Button>} />
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Done today" value={`${doneToday}/${active.length}`} icon={<Check className="size-4" />} />
        <StatCard label="This week" value={`${weekPossible ? Math.min(100, Math.round((weekDone / weekPossible) * 100)) : 0}%`} hint={`${weekDone} of ${weekPossible} target check-ins`} icon={<Repeat className="size-4" />} />
        <StatCard label="Best active streak" value={plural(bestStreak, 'day')} icon={<Flame className="size-4" />} />
        <StatCard label="Total check-ins" value={completions.length} hint="Last 4 months" icon={<Trophy className="size-4" />} />
      </div>

      {active.length === 0 ? (
        <Card><EmptyState icon={<Repeat className="size-6" />} title="No habits yet" description="Build routines like “Review flashcards” or “Read 20 pages”. Check them off daily to grow a streak." action={<Button onClick={() => setFormOpen(true)}><Plus className="size-4" /> Add a habit</Button>} /></Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {active.map((h) => {
            const days = byHabit.get(h.id) ?? new Set<string>();
            const streak = computeStreak(days, today);
            const last28 = Array.from({ length: 28 }, (_, i) => addDays(today, -i)).filter((d) => days.has(d)).length;
            const rate = Math.min(1, last28 / (h.target_days_per_week * 4));
            const heat = Array.from({ length: 84 }, (_, i) => addDays(today, i - 83));
            return (
              <Card key={h.id} className="p-5">
                <div className="flex items-start gap-3">
                  <div className="grid size-10 shrink-0 place-items-center rounded-xl text-white" style={{ background: h.color }}><DynamicIcon name={h.icon} className="size-5" /></div>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-semibold">{h.name}</h3>
                    <p className="text-xs text-muted">{h.target_days_per_week === 7 ? 'Every day' : `${h.target_days_per_week}× a week`} · <span className="font-medium text-fg">{streak.current}-day streak</span> · best {streak.longest}</p>
                  </div>
                  <button onClick={() => { setEditing(h); setFormOpen(true); }} className="rounded-lg p-1.5 text-subtle hover:bg-surface-2 hover:text-fg" aria-label={`Edit ${h.name}`}><Pencil className="size-4" /></button>
                  <button onClick={() => run(`/api/v1/habits/${h.id}`, { method: 'PATCH', body: { archived: true } }, { success: 'Habit archived' })} className="rounded-lg p-1.5 text-subtle hover:bg-surface-2 hover:text-fg" aria-label={`Archive ${h.name}`}><Archive className="size-4" /></button>
                </div>
                <div className="mt-4 grid grid-cols-7 gap-1.5">
                  {last7.map((d) => {
                    const on = days.has(d);
                    const busy = pending.has(`${h.id}:${d}`);
                    return (
                      <button key={d} onClick={() => toggle(h.id, d)} disabled={busy}
                        className={cn('flex flex-col items-center gap-1 rounded-xl border py-2 text-xs transition-colors', on ? 'border-transparent text-white' : 'border-line hover:bg-surface-2', d === today && !on && 'border-primary', busy && 'opacity-60')}
                        style={on ? { background: h.color } : undefined}
                        aria-pressed={on}
                        aria-label={`${h.name} on ${formatDayKey(d, { weekday: 'long', month: 'long', day: 'numeric' })}`}>
                        <span className={on ? 'text-white/80' : 'text-subtle'}>{formatDayKey(d, { weekday: 'narrow' })}</span>
                        <span className="font-semibold">{Number(d.slice(8))}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-4">
                  <div className="mb-1 flex justify-between text-xs text-muted"><span>Last 4 weeks vs target</span><span className="tabular">{Math.round(rate * 100)}%</span></div>
                  <ProgressBar value={rate} label={`${h.name} completion rate`} tone="accent" />
                </div>
                <div className="mt-4 grid grid-flow-col grid-rows-7 gap-[3px]" aria-label={`${h.name} streak calendar, last 12 weeks`} role="img">
                  {heat.map((d) => <span key={d} className="aspect-square rounded-[3px]" title={d} style={{ background: days.has(d) ? h.color : 'var(--surface-2)' }} />)}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {archived.length > 0 && (
        <div className="mt-6">
          <button onClick={() => setShowArchived((s) => !s)} className="text-sm font-medium text-muted hover:text-fg">{showArchived ? 'Hide' : 'Show'} archived habits ({archived.length})</button>
          {showArchived && (
            <Card className="mt-2"><ul className="divide-y divide-line">
              {archived.map((h) => (
                <li key={h.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                  <DynamicIcon name={h.icon} className="size-4 text-muted" /><span className="flex-1">{h.name}</span>
                  <button onClick={() => run(`/api/v1/habits/${h.id}`, { method: 'PATCH', body: { archived: false } }, { success: 'Habit restored' })} className="rounded-lg p-1.5 text-subtle hover:bg-surface-2 hover:text-fg" aria-label={`Restore ${h.name}`}><ArchiveRestore className="size-4" /></button>
                  <DeleteButton label={`Delete ${h.name}`} message={`Delete "${h.name}" and its history?`} onConfirm={() => run(`/api/v1/habits/${h.id}`, { method: 'DELETE' }, { success: 'Habit deleted' })} />
                </li>
              ))}
            </ul></Card>
          )}
        </div>
      )}

      <Card className="mt-6">
        <CardHeader title="Badges" description="Earned by studying consistently" icon={<Trophy className="size-4" />} />
        <ul className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-3 lg:grid-cols-6">
          {achievements.map((a) => (
            <li key={a.id} className={cn('flex flex-col items-center rounded-xl border border-line p-3 text-center', !a.earned_at && 'opacity-45 grayscale')}>
              <div className={cn('grid size-11 place-items-center rounded-full', a.earned_at ? 'bg-primary-soft text-primary' : 'bg-surface-2 text-subtle')}><DynamicIcon name={a.icon} className="size-5" /></div>
              <p className="mt-2 text-xs font-semibold">{a.name}</p>
              <p className="mt-0.5 text-[11px] text-muted">{a.description}</p>
            </li>
          ))}
        </ul>
      </Card>

      <HabitForm open={formOpen} onClose={() => setFormOpen(false)} habit={editing} />
    </div>
  );
}
