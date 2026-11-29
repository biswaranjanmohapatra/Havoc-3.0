'use client';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CalendarDays, Check, ChevronLeft, ChevronRight, List, ListTodo, Pencil, Plus, Repeat, Search, Tags } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Input, PageHeader, Select, Tabs } from '@/components/ui';
import { cn } from '@/lib/cn';
import { DeleteButton, SubjectDot, SubjectManager, useApi, type Subject } from '../shared';
import { formatDayKey, useFmt } from '@/lib/client/time';
import { addDays, weekdayIndex } from '@/lib/domain/dates';
import { TaskFormModal, type Task } from './task-form';

const PRIORITY_TONE = { urgent: 'danger', high: 'warning', medium: 'primary', low: 'neutral' } as const;
const PRIORITY_RANK = { urgent: 0, high: 1, medium: 2, low: 3 };

function TaskRow({ task, subject, onEdit, now }: { task: Task; subject?: Subject; onEdit: () => void; now: number }) {
  const { run } = useApi();
  const fmt = useFmt();
  const done = task.status === 'done';
  const overdue = !done && task.due_at && Date.parse(task.due_at) < now;
  return (
    <li className="group flex items-start gap-3 px-4 py-3 sm:px-5">
      <button
        onClick={() => run(`/api/v1/tasks/${task.id}`, { method: 'PATCH', body: { status: done ? 'todo' : 'done' } }, { success: done ? 'Marked as not done' : 'Task completed · +10 XP' })}
        className={cn('mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border-2 transition-colors', done ? 'border-accent bg-accent text-white' : 'border-line-strong hover:border-primary')}
        aria-label={done ? `Mark "${task.title}" as not done` : `Complete "${task.title}"`}
      >
        {done && <Check className="size-3.5" strokeWidth={3} />}
      </button>
      <div className="min-w-0 flex-1">
        <p className={cn('text-sm font-medium', done && 'text-muted line-through')}>{task.title}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          {subject && <span className="flex items-center gap-1.5"><SubjectDot color={subject.color} />{subject.name}</span>}
          {task.due_at && <span className={cn(overdue && 'font-medium text-danger')}>{overdue ? 'Overdue · ' : ''}{fmt.dateTime(task.due_at)}</span>}
          {task.estimated_minutes && <span>{task.estimated_minutes} min</span>}
          {task.recurrence !== 'none' && <span className="flex items-center gap-1"><Repeat className="size-3" />{task.recurrence}</span>}
          {task.status === 'in_progress' && <Badge tone="accent">In progress</Badge>}
        </div>
      </div>
      <Badge tone={PRIORITY_TONE[task.priority]} className="hidden sm:inline-flex">{task.priority}</Badge>
      <div className="flex opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
        <button onClick={onEdit} className="rounded-lg p-1.5 text-subtle hover:bg-surface-2 hover:text-fg" aria-label={`Edit "${task.title}"`}><Pencil className="size-4" /></button>
        <DeleteButton label={`Delete "${task.title}"`} message={`Delete "${task.title}"?`} onConfirm={() => run(`/api/v1/tasks/${task.id}`, { method: 'DELETE' }, { success: 'Task deleted' })} />
      </div>
    </li>
  );
}

function Calendar({ tasks, subjects, onPick, onEdit }: { tasks: Task[]; subjects: Map<string, Subject>; onPick: (day: string) => void; onEdit: (t: Task) => void }) {
  const fmt = useFmt();
  const todayKey = fmt.today();
  const [month, setMonth] = useState(() => todayKey.slice(0, 7)); // 'YYYY-MM'
  const shift = (n: number) => {
    const [y, m] = month.split('-').map(Number) as [number, number];
    const d = new Date(Date.UTC(y, m - 1 + n, 1));
    setMonth(d.toISOString().slice(0, 7));
  };
  const first = `${month}-01`;
  const start = addDays(first, -weekdayIndex(first));
  const [y, m] = month.split('-').map(Number) as [number, number];
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const total = Math.ceil((weekdayIndex(first) + daysInMonth) / 7) * 7;
  const cells = Array.from({ length: total }, (_, i) => addDays(start, i));
  const byDay = new Map<string, Task[]>();
  for (const t of tasks) if (t.due_at) {
    const k = fmt.dayKey(t.due_at);
    byDay.set(k, [...(byDay.get(k) ?? []), t]);
  }
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="font-semibold">{formatDayKey(first, { month: 'long', year: 'numeric' })}</h2>
        <div className="flex gap-1">
          <Button size="icon" variant="ghost" aria-label="Previous month" onClick={() => shift(-1)}><ChevronLeft className="size-4" /></Button>
          <Button size="sm" variant="ghost" onClick={() => setMonth(todayKey.slice(0, 7))}>Today</Button>
          <Button size="icon" variant="ghost" aria-label="Next month" onClick={() => shift(1)}><ChevronRight className="size-4" /></Button>
        </div>
      </div>
      <div className="grid grid-cols-7 border-b border-line text-center text-xs font-medium text-subtle">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="py-2">{d}</div>)}
      </div>
      <div className="grid grid-cols-7">
        {cells.map((key) => {
          const items = byDay.get(key) ?? [];
          const inMonth = key.startsWith(month);
          return (
            <div key={key} className={cn('min-h-20 border-r border-b border-line p-1.5 text-left sm:min-h-28 [&:nth-child(7n)]:border-r-0', !inMonth && 'bg-surface-2/50')}>
              <button onClick={() => onPick(key)} className={cn('mb-1 grid size-6 place-items-center rounded-full text-xs hover:bg-surface-3', key === todayKey ? 'bg-primary font-semibold text-primary-fg hover:bg-primary' : !inMonth && 'text-subtle')} aria-label={`Add task on ${formatDayKey(key, { weekday: 'long', month: 'long', day: 'numeric' })}`}>
                {Number(key.slice(8))}
              </button>
              <ul className="space-y-1">
                {items.slice(0, 3).map((t) => (
                  <li key={t.id}>
                    <button onClick={() => onEdit(t)} className={cn('flex w-full items-center gap-1 truncate rounded-md bg-surface-2 px-1.5 py-0.5 text-left text-[11px] hover:bg-surface-3', t.status === 'done' && 'text-muted line-through')}>
                      <SubjectDot color={subjects.get(t.subject_id ?? '')?.color} className="size-1.5" />
                      <span className="truncate">{t.title}</span>
                    </button>
                  </li>
                ))}
                {items.length > 3 && <li className="px-1.5 text-[11px] text-muted">+{items.length - 3} more</li>}
              </ul>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

export function TaskBoard({ tasks, subjects }: { tasks: Task[]; subjects: Subject[] }) {
  const params = useSearchParams();
  const [view, setView] = useState<'list' | 'calendar'>('list');
  const [status, setStatus] = useState<'open' | 'done' | 'all'>('open');
  const [subject, setSubject] = useState('');
  const [priority, setPriority] = useState('');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Task | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [defaultDue, setDefaultDue] = useState<string>();
  const [subjectsOpen, setSubjectsOpen] = useState(params.get('subjects') === '1');
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const fmt = useFmt();
  const [now] = useState(() => Date.now());

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return tasks
      .filter((t) => (status === 'all' ? true : status === 'done' ? t.status === 'done' : t.status !== 'done'))
      .filter((t) => !subject || t.subject_id === subject)
      .filter((t) => !priority || t.priority === priority)
      .filter((t) => !needle || t.title.toLowerCase().includes(needle) || t.description.toLowerCase().includes(needle))
      .sort((a, b) => {
        if (status === 'done') return (b.completed_at ?? '').localeCompare(a.completed_at ?? '');
        if (a.due_at && b.due_at && a.due_at !== b.due_at) return a.due_at < b.due_at ? -1 : 1;
        if (!!a.due_at !== !!b.due_at) return a.due_at ? -1 : 1;
        return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      });
  }, [tasks, status, subject, priority, q]);

  const groups = useMemo(() => {
    if (status === 'done') return [{ label: 'Completed', items: filtered }];
    const todayKey = fmt.dayKey(new Date(now));
    const g: Record<string, Task[]> = { Overdue: [], Today: [], 'Next 7 days': [], Later: [], 'No due date': [] };
    for (const t of filtered) {
      if (!t.due_at) g['No due date']!.push(t);
      else if (t.status !== 'done' && Date.parse(t.due_at) < now) g.Overdue!.push(t);
      else if (fmt.dayKey(t.due_at) === todayKey) g.Today!.push(t);
      else if (Date.parse(t.due_at) - now < 7 * 86_400_000) g['Next 7 days']!.push(t);
      else g.Later!.push(t);
    }
    return Object.entries(g).filter(([, items]) => items.length).map(([label, items]) => ({ label, items }));
  }, [filtered, status, fmt, now]);

  const openCount = tasks.filter((t) => t.status !== 'done').length;

  return (
    <div>
      <PageHeader
        title="My Tasks"
        description={`${openCount} open task${openCount === 1 ? '' : 's'}`}
        actions={
          <>
            <Button variant="outline" onClick={() => setSubjectsOpen(true)}><Tags className="size-4" /> Subjects</Button>
            <Button onClick={() => { setEditing(null); setDefaultDue(undefined); setFormOpen(true); }}><Plus className="size-4" /> New task</Button>
          </>
        }
      />
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <Tabs label="View" value={view} onChange={setView} options={[{ value: 'list', label: <span className="flex items-center gap-1.5"><List className="size-4" />List</span> }, { value: 'calendar', label: <span className="flex items-center gap-1.5"><CalendarDays className="size-4" />Calendar</span> }]} />
        <div className="flex flex-1 flex-wrap gap-2">
          <div className="relative min-w-48 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" />
            <Input aria-label="Search tasks" placeholder="Search tasks" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
          </div>
          <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="w-auto!">
            <option value="open">Open</option>
            <option value="done">Completed</option>
            <option value="all">All</option>
          </Select>
          <Select aria-label="Subject filter" value={subject} onChange={(e) => setSubject(e.target.value)} className="w-auto!">
            <option value="">All subjects</option>
            {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
          <Select aria-label="Priority filter" value={priority} onChange={(e) => setPriority(e.target.value)} className="w-auto!">
            <option value="">Any priority</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </Select>
        </div>
      </div>

      {view === 'calendar' ? (
        <Calendar tasks={filtered} subjects={subjectMap} onPick={(day) => { setEditing(null); setDefaultDue(`${day}T17:00`); setFormOpen(true); }} onEdit={(t) => { setEditing(t); setFormOpen(true); }} />
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState icon={<ListTodo className="size-6" />} title={tasks.length ? 'No tasks match these filters' : 'No tasks yet'} description={tasks.length ? 'Try clearing a filter.' : 'Add your homework, readings and revision as tasks to start planning.'} action={!tasks.length && <Button onClick={() => setFormOpen(true)}><Plus className="size-4" /> Add your first task</Button>} />
        </Card>
      ) : (
        <div className="space-y-4">
          {groups.map((g) => (
            <Card key={g.label} as="section">
              <h2 className={cn('border-b border-line px-5 py-2.5 text-xs font-semibold tracking-wider uppercase', g.label === 'Overdue' ? 'text-danger' : 'text-subtle')}>{g.label} · {g.items.length}</h2>
              <ul className="divide-y divide-line">
                {g.items.map((t) => <TaskRow key={t.id} task={t} now={now} subject={subjectMap.get(t.subject_id ?? '')} onEdit={() => { setEditing(t); setFormOpen(true); }} />)}
              </ul>
            </Card>
          ))}
        </div>
      )}

      <TaskFormModal open={formOpen} onClose={() => setFormOpen(false)} subjects={subjects} task={editing} defaultDue={defaultDue} />
      <SubjectManager subjects={subjects} open={subjectsOpen} onClose={() => setSubjectsOpen(false)} />
    </div>
  );
}
