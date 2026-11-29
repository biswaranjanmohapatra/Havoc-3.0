'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarClock, Check, ChevronLeft, ChevronRight, GraduationCap, Plus, Repeat, Wand2 } from 'lucide-react';
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, Modal, PageHeader, Select } from '@/components/ui';
import { cn } from '@/lib/cn';
import { addDays, formatMinutes } from '@/lib/domain/dates';
import { expandBlocks, formatMinuteOfDay, type PlannerBlock } from '@/lib/domain/planner';
import { DeleteButton, SubjectDot, SubjectSelect, useApi, type Subject } from '../shared';
import { formatDayKey, useFmt } from '@/lib/client/time';

type Exam = { id: string; title: string; exam_date: string; subject_id: string | null; topics: string[] };
const KIND_TONE = { study: 'primary', revision: 'accent', practice: 'warning', break: 'neutral' } as const;
const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function BlockForm({ open, onClose, subjects, tasks, exams }: { open: boolean; onClose: () => void; subjects: Subject[]; tasks: { id: string; title: string }[]; exams: Exam[] }) {
  const { run, busy } = useApi();
  const fmt = useFmt();
  const [f, setF] = useState({ title: '', kind: 'study', start: '', duration: '60', recurrence: 'none', subject_id: null as string | null, task_id: '', exam_id: '' });
  const [error, setError] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const d = Number(f.duration);
    if (!f.title.trim()) return setError('Give the block a title');
    if (!f.start) return setError('Choose a start time');
    if (!Number.isInteger(d) || d < 5 || d > 600) return setError('Duration must be 5–600 minutes');
    const ok = await run('/api/v1/planner', { body: { title: f.title, kind: f.kind, starts_at: fmt.fromInput(f.start), duration_minutes: d, recurrence: f.recurrence, subject_id: f.subject_id, task_id: f.task_id || null, exam_id: f.exam_id || null } }, { success: 'Added to your plan' });
    if (ok) onClose();
  }
  return (
    <Modal open={open} onClose={onClose} title="Add study block" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" form="block-form" loading={busy}>Add block</Button></>}>
      <form id="block-form" onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Title" htmlFor="b-title"><Input id="b-title" value={f.title} onChange={set('title')} maxLength={120} placeholder="e.g. Calculus practice" autoFocus /></Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Starts" htmlFor="b-start"><Input id="b-start" type="datetime-local" value={f.start} onChange={set('start')} /></Field>
          <Field label="Minutes" htmlFor="b-dur"><Input id="b-dur" type="number" min={5} max={600} step={5} value={f.duration} onChange={set('duration')} /></Field>
          <Field label="Type" htmlFor="b-kind">
            <Select id="b-kind" value={f.kind} onChange={set('kind')}><option value="study">Study</option><option value="revision">Revision</option><option value="practice">Practice</option><option value="break">Break</option></Select>
          </Field>
          <Field label="Repeat" htmlFor="b-rec">
            <Select id="b-rec" value={f.recurrence} onChange={set('recurrence')}><option value="none">Once</option><option value="daily">Every day</option><option value="weekdays">Weekdays</option><option value="weekly">Weekly</option></Select>
          </Field>
          <Field label="Subject" htmlFor="b-sub"><SubjectSelect id="b-sub" subjects={subjects} value={f.subject_id} onChange={(v) => setF((x) => ({ ...x, subject_id: v }))} /></Field>
          <Field label="Linked task" htmlFor="b-task">
            <Select id="b-task" value={f.task_id} onChange={set('task_id')}><option value="">None</option>{tasks.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</Select>
          </Field>
        </div>
        {exams.length > 0 && (
          <Field label="For exam" htmlFor="b-exam"><Select id="b-exam" value={f.exam_id} onChange={set('exam_id')}><option value="">None</option>{exams.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</Select></Field>
        )}
        {error && <p className="text-sm text-danger" role="alert">{error}</p>}
      </form>
    </Modal>
  );
}

function AutoScheduleModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { run, busy } = useApi();
  const [mins, setMins] = useState([120, 120, 120, 120, 120, 180, 120]);
  const [start, setStart] = useState('17:00');
  const [block, setBlock] = useState('50');
  const [brk, setBrk] = useState('10');
  const [result, setResult] = useState<{ scheduled: number; unscheduled: { title: string; remainingMinutes: number; reason: string }[] } | null>(null);
  async function go() {
    const [h, m] = start.split(':').map(Number) as [number, number];
    const res = await run<{ scheduled: number; unscheduled: { title: string; remainingMinutes: number; reason: string }[] }>(
      '/api/v1/planner/auto-schedule',
      { body: { minutes_per_weekday: mins, start_minute: h * 60 + m, max_block_minutes: Number(block), break_minutes: Number(brk), horizon_days: 14 } },
      { success: 'Plan updated' },
    );
    if (res) setResult(res);
  }
  return (
    <Modal open={open} onClose={() => { setResult(null); onClose(); }} wide title="Smart scheduling" description="Fits your open tasks into free time over the next 14 days, earliest deadline first, then by priority. Re-running replaces blocks it created before."
      footer={<><Button variant="ghost" onClick={onClose}>Close</Button><Button onClick={go} loading={busy}><Wand2 className="size-4" /> Schedule my tasks</Button></>}>
      <div className="space-y-5">
        <div>
          <p className="mb-2 text-sm font-medium">Minutes available each day</p>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
            {DAY_NAMES.map((d, i) => (
              <label key={d} className="text-center text-xs text-muted">
                {d}
                <Input type="number" min={0} max={960} step={15} value={mins[i]} onChange={(e) => setMins((m) => m.map((v, j) => (j === i ? Math.max(0, Math.min(960, Number(e.target.value) || 0)) : v)))} className="mt-1 px-1 text-center" />
              </label>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Start time" htmlFor="as-start"><Input id="as-start" type="time" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
          <Field label="Longest block (min)" htmlFor="as-block"><Input id="as-block" type="number" min={15} max={180} value={block} onChange={(e) => setBlock(e.target.value)} /></Field>
          <Field label="Break (min)" htmlFor="as-brk"><Input id="as-brk" type="number" min={0} max={60} value={brk} onChange={(e) => setBrk(e.target.value)} /></Field>
        </div>
        {result && (
          <div className="rounded-xl bg-surface-2 p-4 text-sm" role="status">
            <p className="font-medium">Scheduled {result.scheduled} block{result.scheduled === 1 ? '' : 's'}.</p>
            {result.unscheduled.length > 0 && (
              <ul className="mt-2 space-y-1 text-muted">
                {result.unscheduled.map((u) => <li key={u.title}>• <span className="text-fg">{u.title}</span> — {u.reason} ({u.remainingMinutes} min left)</li>)}
              </ul>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}

function ExamPanel({ exams, subjects }: { exams: Exam[]; subjects: Subject[] }) {
  const { run, busy } = useApi();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: '', date: '', subject_id: null as string | null, topics: '' });
  const [planFor, setPlanFor] = useState<Exam | null>(null);
  const [daily, setDaily] = useState('90');
  const [start, setStart] = useState('18:00');
  const fmt = useFmt();
  const today = fmt.today();
  async function addExam(e: React.FormEvent) {
    e.preventDefault();
    const topics = f.topics.split(/[\n,]+/).map((t) => t.trim()).filter(Boolean).slice(0, 50);
    const ok = await run('/api/v1/exams', { body: { title: f.title, exam_date: f.date, subject_id: f.subject_id, topics } }, { success: 'Exam added' });
    if (ok) { setOpen(false); setF({ title: '', date: '', subject_id: null, topics: '' }); }
  }
  async function generate() {
    if (!planFor) return;
    const [h, m] = start.split(':').map(Number) as [number, number];
    const ok = await run<{ created: number }>('/api/v1/planner/exam-plan', { body: { exam_id: planFor.id, daily_minutes: Number(daily), start_minute: h * 60 + m } });
    if (ok) { setPlanFor(null); alert(`Created ${ok.created} study and revision blocks for ${planFor.title}.`); }
  }
  return (
    <Card>
      <CardHeader title="Exams" description="Countdowns and preparation plans" icon={<GraduationCap className="size-4" />} action={<Button size="sm" variant="outline" onClick={() => setOpen(true)}><Plus className="size-4" /> Exam</Button>} />
      <ul className="mt-3 space-y-2 px-5 pb-5">
        {exams.length === 0 && <li className="rounded-xl bg-surface-2 p-4 text-sm text-muted">Add an exam to get a countdown and an automatic preparation plan with spaced revision.</li>}
        {exams.map((x) => {
          const days = Math.round((Date.parse(x.exam_date) - Date.parse(today)) / 86_400_000);
          return (
            <li key={x.id} className="rounded-xl border border-line p-3">
              <div className="flex items-start gap-3">
                <div className={cn('grid size-12 shrink-0 place-items-center rounded-xl text-center leading-none', days <= 7 ? 'bg-danger-soft text-danger' : 'bg-primary-soft text-primary')}>
                  <div><div className="tabular text-lg font-semibold">{Math.max(0, days)}</div><div className="text-[10px]">days</div></div>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 font-medium"><SubjectDot color={subjects.find((s) => s.id === x.subject_id)?.color} />{x.title}</p>
                  <p className="text-xs text-muted">{formatDayKey(x.exam_date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} · {x.topics.length} topic{x.topics.length === 1 ? '' : 's'}</p>
                </div>
                <DeleteButton label={`Delete ${x.title}`} message={`Delete "${x.title}" and its plan?`} onConfirm={() => run(`/api/v1/exams/${x.id}`, { method: 'DELETE' }, { success: 'Exam deleted' })} />
              </div>
              {days > 0 && <Button size="sm" variant="secondary" className="mt-3 w-full" onClick={() => setPlanFor(x)}><Wand2 className="size-4" /> Generate prep plan</Button>}
            </li>
          );
        })}
      </ul>
      <Modal open={open} onClose={() => setOpen(false)} title="Add exam" footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" form="exam-form" loading={busy} disabled={!f.title.trim() || !f.date}>Add exam</Button></>}>
        <form id="exam-form" onSubmit={addExam} className="space-y-4">
          <Field label="Exam" htmlFor="x-title"><Input id="x-title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={120} placeholder="e.g. Physics final" /></Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Date" htmlFor="x-date"><Input id="x-date" type="date" min={today} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
            <Field label="Subject" htmlFor="x-sub"><SubjectSelect id="x-sub" subjects={subjects} value={f.subject_id} onChange={(v) => setF({ ...f, subject_id: v })} /></Field>
          </div>
          <Field label="Topics" htmlFor="x-topics" hint="Comma or line separated. Each topic gets learn + spaced revision sessions.">
            <textarea id="x-topics" value={f.topics} onChange={(e) => setF({ ...f, topics: e.target.value })} className="min-h-24 w-full rounded-xl border border-line-strong bg-surface px-3 py-2.5 text-sm focus:border-primary focus:outline-none" placeholder={'Kinematics, Forces, Energy, Waves'} />
          </Field>
        </form>
      </Modal>
      <Modal open={!!planFor} onClose={() => setPlanFor(null)} title={`Prep plan: ${planFor?.title ?? ''}`} description="Topics are learnt first, then revised 1, 3, 7 and 14 days later, with a timed practice exam the day before. Regenerating replaces the previous plan for this exam."
        footer={<><Button variant="ghost" onClick={() => setPlanFor(null)}>Cancel</Button><Button onClick={generate} loading={busy}>Create plan</Button></>}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Minutes per day" htmlFor="pp-daily"><Input id="pp-daily" type="number" min={15} max={600} step={15} value={daily} onChange={(e) => setDaily(e.target.value)} /></Field>
          <Field label="Daily start time" htmlFor="pp-start"><Input id="pp-start" type="time" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
        </div>
      </Modal>
    </Card>
  );
}

export function PlannerView({ blocks, exams, subjects, tasks, weekStart, today, timeZone }: { blocks: PlannerBlock[]; exams: Exam[]; subjects: Subject[]; tasks: { id: string; title: string }[]; weekStart: string; today: string; timeZone: string }) {
  const router = useRouter();
  const { run } = useApi();
  const [addOpen, setAddOpen] = useState(false);
  const [autoOpen, setAutoOpen] = useState(false);
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const occurrences = useMemo(() => expandBlocks(blocks, weekStart, 7, timeZone), [blocks, weekStart, timeZone]);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const weekTotal = occurrences.filter((o) => o.block.kind !== 'break').reduce((s, o) => s + o.block.duration_minutes, 0);
  const done = occurrences.filter((o) => o.completed).length;

  function toggle(o: (typeof occurrences)[number]) {
    const dates = o.completed ? o.block.completed_dates.filter((d) => d !== o.day) : [...o.block.completed_dates, o.day];
    run(`/api/v1/planner/${o.block.id}`, { method: 'PATCH', body: { completed_dates: dates.slice(-400) } });
  }
  const label = `${formatDayKey(weekStart, { month: 'short', day: 'numeric' })} – ${formatDayKey(addDays(weekStart, 6), { month: 'short', day: 'numeric' })}`;

  return (
    <div>
      <PageHeader
        title="Study Planner"
        description={`${formatMinutes(weekTotal)} planned this week · ${done}/${occurrences.length} blocks done`}
        actions={<><Button variant="outline" onClick={() => setAutoOpen(true)}><Wand2 className="size-4" /> Auto-schedule tasks</Button><Button onClick={() => setAddOpen(true)}><Plus className="size-4" /> Add block</Button></>}
      />
      <div className="grid grid-cols-1 gap-4 2xl:grid-cols-[1fr_320px]">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="font-semibold">{label}</h2>
            <div className="flex gap-1">
              <Button size="icon" variant="ghost" aria-label="Previous week" onClick={() => router.push(`/planner?week=${addDays(weekStart, -7)}`)}><ChevronLeft className="size-4" /></Button>
              <Button size="sm" variant="ghost" onClick={() => router.push('/planner')}>This week</Button>
              <Button size="icon" variant="ghost" aria-label="Next week" onClick={() => router.push(`/planner?week=${addDays(weekStart, 7)}`)}><ChevronRight className="size-4" /></Button>
            </div>
          </div>
          {occurrences.length === 0 ? (
            <EmptyState icon={<CalendarClock className="size-6" />} title="Nothing planned this week" description="Add study blocks, auto-schedule your tasks, or generate an exam prep plan." action={<Button variant="outline" onClick={() => setAutoOpen(true)}><Wand2 className="size-4" /> Auto-schedule tasks</Button>} />
          ) : (
            <div className="grid divide-y divide-line md:grid-cols-7 md:divide-x md:divide-y-0">
              {days.map((day, i) => {
                const items = occurrences.filter((o) => o.day === day);
                const total = items.filter((o) => o.block.kind !== 'break').reduce((s, o) => s + o.block.duration_minutes, 0);
                return (
                  <section key={day} className={cn('min-h-24 p-2 md:min-h-96', day === today && 'bg-primary-soft/40')} aria-label={day}>
                    <div className="mb-2 flex items-baseline justify-between px-1 md:block">
                      <p className={cn('text-xs font-semibold tracking-wide uppercase', day === today ? 'text-primary' : 'text-subtle')}>{DAY_NAMES[i]} {Number(day.slice(8))}</p>
                      <p className="tabular text-xs text-muted">{total ? formatMinutes(total) : '—'}</p>
                    </div>
                    <ul className="space-y-1.5">
                      {items.map((o) => {
                        const color = subjectMap.get(o.block.subject_id ?? '')?.color ?? 'var(--primary)';
                        return (
                          <li key={`${o.block.id}-${o.day}`} className={cn('group relative rounded-lg border border-line bg-surface p-2 text-xs shadow-sm', o.completed && 'opacity-60')} style={{ borderLeft: `3px solid ${color}` }}>
                            <p className={cn('pr-6 leading-snug font-medium [overflow-wrap:anywhere] md:pr-0', o.completed && 'line-through')}>{o.block.title}</p>
                            <div className="mt-1.5 flex items-center gap-1.5">
                              <button onClick={() => toggle(o)} className={cn('grid size-4 shrink-0 place-items-center rounded border', o.completed ? 'border-accent bg-accent text-white' : 'border-line-strong')} aria-label={o.completed ? `Mark ${o.block.title} not done` : `Mark ${o.block.title} done`}>
                                {o.completed && <Check className="size-3" strokeWidth={3} />}
                              </button>
                              <span className="tabular text-muted">{formatMinuteOfDay(o.minuteOfDay)} · {o.block.duration_minutes}m</span>
                              {o.block.recurrence !== 'none' && <Repeat className="size-3 shrink-0 text-subtle" aria-label="Repeats" />}
                            </div>
                            <Badge tone={KIND_TONE[o.block.kind]} className="mt-1.5 px-1.5 py-0 text-[10px]">{o.block.kind}</Badge>
                            <div className="absolute top-1 right-1 rounded-lg bg-surface opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
                              <DeleteButton label={`Delete ${o.block.title}`} message={o.block.recurrence === 'none' ? `Delete "${o.block.title}"?` : `Delete every repeat of "${o.block.title}"?`} onConfirm={() => run(`/api/v1/planner/${o.block.id}`, { method: 'DELETE' }, { success: 'Block removed' })} />
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })}
            </div>
          )}
        </Card>
        <ExamPanel exams={exams} subjects={subjects} />
      </div>
      <BlockForm open={addOpen} onClose={() => setAddOpen(false)} subjects={subjects} tasks={tasks} exams={exams} />
      <AutoScheduleModal open={autoOpen} onClose={() => setAutoOpen(false)} />
    </div>
  );
}
