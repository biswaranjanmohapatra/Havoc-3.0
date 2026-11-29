'use client';
import { useRef, useState } from 'react';
import { BookOpenCheck, CalendarPlus, CalendarRange, FileUp, Info, Layers, ListChecks, ListPlus, ListTree, Plus, Sparkles, Wand2, X } from 'lucide-react';
import { Badge, Button, Card, Field, Input, PageHeader, Textarea } from '@/components/ui';
import { cn } from '@/lib/cn';
import { api } from '@/lib/client/api';
import { useToast } from '@/components/app/toast';
import { addDays, weekdayIndex } from '@/lib/domain/dates';
import type { AssistantResponse } from '@/lib/ai/types';
import { useApi, type Subject } from '../shared';
import { formatDayKey, useFmt } from '@/lib/client/time';
import { SourceBadge } from '../notes/ai-results';

type Tool = 'timetable' | 'study_plan' | 'breakdown' | 'questions' | 'summarize' | 'revision';
const TOOLS: { id: Tool; label: string; icon: typeof Sparkles; blurb: string }[] = [
  { id: 'timetable', label: 'Weekly timetable', icon: CalendarRange, blurb: 'Balance your subjects across the week.' },
  { id: 'study_plan', label: 'Study plan', icon: Wand2, blurb: 'A day-by-day plan towards a goal or exam.' },
  { id: 'breakdown', label: 'Break down a topic', icon: ListTree, blurb: 'Turn a big topic into bite-sized tasks.' },
  { id: 'questions', label: 'Practice questions', icon: ListChecks, blurb: 'Test yourself on your notes.' },
  { id: 'summarize', label: 'Summarise notes', icon: BookOpenCheck, blurb: 'Paste or upload notes to condense them.' },
  { id: 'revision', label: 'Revision schedule', icon: CalendarPlus, blurb: 'Spaced-repetition dates for each topic.' },
];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function TopicList({ topics, setTopics }: { topics: string[]; setTopics: (t: string[]) => void }) {
  const [v, setV] = useState('');
  return (
    <div>
      <form onSubmit={(e) => { e.preventDefault(); const parts = v.split(',').map((x) => x.trim()).filter(Boolean); if (parts.length) setTopics([...topics, ...parts].slice(0, 30)); setV(''); }} className="flex gap-2">
        <Input aria-label="Add topic" value={v} onChange={(e) => setV(e.target.value)} placeholder="Add a topic (comma separated)" maxLength={500} />
        <Button type="submit" variant="secondary" disabled={!v.trim()}><Plus className="size-4" /></Button>
      </form>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {topics.map((t, i) => <Badge key={`${t}-${i}`} className="py-1">{t}<button onClick={() => setTopics(topics.filter((_, j) => j !== i))} aria-label={`Remove ${t}`}><X className="size-3" /></button></Badge>)}
      </div>
    </div>
  );
}

export function Assistant({ aiConfigured, subjects }: { aiConfigured: boolean; subjects: Subject[] }) {
  const toast = useToast();
  const fmt = useFmt();
  const at = fmt.at;
  const { run, busy: saving } = useApi();
  const [tool, setTool] = useState<Tool>('study_plan');
  const [loading, setLoading] = useState(false);
  const [res, setRes] = useState<AssistantResponse | null>(null);
  const [startTime, setStartTime] = useState('17:00');
  const fileRef = useRef<HTMLInputElement>(null);

  const [tt, setTt] = useState({ subjects: subjects.slice(0, 8).map((s) => ({ name: s.name, weight: 3 })), mins: [120, 120, 120, 120, 120, 90, 60], goals: '' });
  const [ttName, setTtName] = useState('');
  const [plan, setPlan] = useState({ goal: '', exam: '', topics: [] as string[], daily: '90' });
  const [bd, setBd] = useState({ topic: '', total: '180' });
  const [text, setText] = useState('');
  const [count, setCount] = useState('8');
  const [rev, setRev] = useState({ topics: [] as string[], start: fmt.today() });

  async function generate() {
    let body: Record<string, unknown>;
    switch (tool) {
      case 'timetable':
        if (!tt.subjects.length) return toast('Add at least one subject', 'error');
        body = { action: tool, subjects: tt.subjects, minutes_per_weekday: tt.mins, goals: tt.goals || undefined };
        break;
      case 'study_plan':
        if (!plan.goal.trim() || !plan.topics.length) return toast('Add a goal and at least one topic', 'error');
        body = { action: tool, goal: plan.goal, topics: plan.topics, daily_minutes: Number(plan.daily) || 60, exam_date: plan.exam || undefined };
        break;
      case 'breakdown':
        if (!bd.topic.trim()) return toast('Enter a topic', 'error');
        body = { action: tool, topic: bd.topic, total_minutes: Number(bd.total) || 120 };
        break;
      case 'questions':
      case 'summarize':
        if (text.trim().length < 40) return toast('Paste a few sentences of notes first', 'error');
        body = tool === 'questions' ? { action: tool, text: text.slice(0, 30000), count: Number(count) || 8 } : { action: tool, text: text.slice(0, 60000) };
        break;
      case 'revision':
        if (!rev.topics.length) return toast('Add at least one topic', 'error');
        body = { action: tool, topics: rev.topics, start_date: rev.start };
        break;
    }
    setLoading(true);
    setRes(null);
    try {
      setRes(await api<AssistantResponse>('/api/v1/ai', { body }));
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Failed', 'error');
    } finally {
      setLoading(false);
    }
  }

  async function upload(file: File) {
    const form = new FormData();
    form.append('file', file);
    const r = await fetch('/api/v1/ai/extract', { method: 'POST', body: form });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) return toast(data.error ?? 'Upload failed', 'error');
    setText(data.text);
    toast(`Loaded ${data.name}`);
  }

  // ---- save actions ----
  async function saveTimetable() {
    if (res?.result.action !== 'timetable') return;
    const today = fmt.today();
    const monday = addDays(today, -weekdayIndex(today));
    const blocks = res.result.data.days.flatMap((d, i) => {
      let cursor = startTime;
      const day = addDays(monday, DAYS.indexOf(d.weekday) >= 0 ? DAYS.indexOf(d.weekday) : i);
      return d.blocks.map((b) => {
        const startsAt = at(day, cursor);
        const [h, m] = cursor.split(':').map(Number) as [number, number];
        const next = Math.min(23 * 60 + 55, h * 60 + m + b.minutes + 10);
        cursor = `${String(Math.floor(next / 60)).padStart(2, '0')}:${String(next % 60).padStart(2, '0')}`;
        return { title: `${b.subject}${b.focus ? ` — ${b.focus}` : ''}`.slice(0, 120), starts_at: startsAt, duration_minutes: Math.max(5, Math.min(600, Math.round(b.minutes))), recurrence: 'weekly', kind: 'study', subject_id: subjects.find((s) => s.name.toLowerCase() === b.subject.toLowerCase())?.id ?? null };
      });
    });
    if (blocks.length) await run('/api/v1/planner/bulk', { body: { blocks: blocks.slice(0, 200) } }, { success: `Added ${blocks.length} weekly blocks to your planner` });
  }
  async function savePlan() {
    if (res?.result.action !== 'study_plan') return;
    const blocks = res.result.data.days.flatMap((d) => {
      let offset = 0;
      return d.items.map((it) => {
        const s = new Date(Date.parse(at(d.day, startTime)) + offset * 60_000);
        offset += it.minutes + 10;
        return { title: it.title.slice(0, 120), kind: it.kind, starts_at: s.toISOString(), duration_minutes: Math.max(5, Math.min(600, Math.round(it.minutes))) };
      });
    }).filter((b) => !Number.isNaN(Date.parse(b.starts_at)));
    if (blocks.length) await run('/api/v1/planner/bulk', { body: { blocks: blocks.slice(0, 200) } }, { success: `Added ${Math.min(200, blocks.length)} blocks to your planner` });
  }
  async function saveTasks() {
    if (res?.result.action !== 'breakdown') return;
    const tasks = res.result.data.tasks.slice(0, 50).map((t) => ({ title: t.title.slice(0, 200), estimated_minutes: Math.max(5, Math.min(1440, Math.round(t.minutes))) }));
    await run('/api/v1/tasks/bulk', { body: { tasks } }, { success: `Added ${tasks.length} tasks` });
  }
  async function saveCards() {
    if (res?.result.action !== 'questions') return;
    const cards = res.result.data.questions.filter((q) => q.answer.trim()).map((q) => ({ front: q.question.slice(0, 1000), back: q.answer.slice(0, 2000), deck: 'Assistant' }));
    if (cards.length) await run('/api/v1/flashcards/bulk', { body: { cards } }, { success: `Saved ${cards.length} flashcards to the “Assistant” deck` });
  }
  async function saveRevision() {
    if (res?.result.action !== 'revision') return;
    const blocks = res.result.data.schedule.flatMap((s) => s.dates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).map((d) => ({ title: `Revise: ${s.topic}`.slice(0, 120), kind: 'revision', starts_at: at(d, startTime), duration_minutes: 30 })));
    if (blocks.length) await run('/api/v1/planner/bulk', { body: { blocks: blocks.slice(0, 200) } }, { success: `Added ${Math.min(200, blocks.length)} revision blocks` });
  }

  const r = res?.result;
  return (
    <div>
      <PageHeader title="AI Study Assistant" description="Plans, breakdowns and practice — generated for you, saved where you need them."
        actions={aiConfigured ? <Badge tone="primary" className="py-1"><Sparkles className="size-3.5" /> AI connected</Badge> : <Badge className="py-1"><Info className="size-3.5" /> Built-in mode</Badge>} />
      {!aiConfigured && (
        <div className="mb-4 rounded-xl border border-line bg-surface p-4 text-sm text-muted" role="note">
          <strong className="text-fg">AI is not configured on this server.</strong> Every tool still works using StudyStreak&apos;s built-in planners and generators.
          An administrator can enable AI by setting <code className="rounded bg-surface-2 px-1">ANTHROPIC_API_KEY</code> on the server.
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_1fr]">
        <nav aria-label="Assistant tools" className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
          {TOOLS.map(({ id, label, icon: Icon, blurb }) => (
            <button key={id} onClick={() => { setTool(id); setRes(null); }} aria-current={tool === id}
              className={cn('flex min-w-44 items-start gap-3 rounded-xl border p-3 text-left transition-colors lg:min-w-0', tool === id ? 'border-primary bg-primary-soft' : 'border-line bg-surface hover:bg-surface-2')}>
              <Icon className={cn('mt-0.5 size-5 shrink-0', tool === id ? 'text-primary' : 'text-muted')} />
              <span><span className="block text-sm font-medium">{label}</span><span className="hidden text-xs text-muted lg:block">{blurb}</span></span>
            </button>
          ))}
        </nav>

        <div className="space-y-4">
          <Card className="space-y-4 p-5">
            {tool === 'timetable' && (
              <>
                <div>
                  <p className="mb-2 text-sm font-medium">Subjects and priority (1–5)</p>
                  <ul className="space-y-2">
                    {tt.subjects.map((s, i) => (
                      <li key={`${s.name}-${i}`} className="flex items-center gap-3">
                        <span className="flex-1 text-sm">{s.name}</span>
                        <input type="range" min={1} max={5} value={s.weight} aria-label={`${s.name} priority`} onChange={(e) => setTt({ ...tt, subjects: tt.subjects.map((x, j) => (j === i ? { ...x, weight: Number(e.target.value) } : x)) })} className="w-32 accent-[var(--primary)]" />
                        <span className="tabular w-4 text-sm">{s.weight}</span>
                        <button onClick={() => setTt({ ...tt, subjects: tt.subjects.filter((_, j) => j !== i) })} aria-label={`Remove ${s.name}`} className="text-subtle hover:text-danger"><X className="size-4" /></button>
                      </li>
                    ))}
                  </ul>
                  <form onSubmit={(e) => { e.preventDefault(); if (ttName.trim()) setTt({ ...tt, subjects: [...tt.subjects, { name: ttName.trim().slice(0, 60), weight: 3 }].slice(0, 15) }); setTtName(''); }} className="mt-2 flex gap-2">
                    <Input aria-label="Add subject" value={ttName} onChange={(e) => setTtName(e.target.value)} placeholder="Add subject" />
                    <Button type="submit" variant="secondary" disabled={!ttName.trim()}><Plus className="size-4" /></Button>
                  </form>
                </div>
                <div>
                  <p className="mb-2 text-sm font-medium">Minutes available</p>
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
                    {DAYS.map((d, i) => <label key={d} className="text-center text-xs text-muted">{d}<Input type="number" min={0} max={960} step={15} value={tt.mins[i]} onChange={(e) => setTt({ ...tt, mins: tt.mins.map((m, j) => (j === i ? Math.max(0, Math.min(960, Number(e.target.value) || 0)) : m)) })} className="mt-1 px-1 text-center" /></label>)}
                  </div>
                </div>
                <Field label="Goals (optional)" htmlFor="tt-goals"><Input id="tt-goals" value={tt.goals} onChange={(e) => setTt({ ...tt, goals: e.target.value })} maxLength={1000} placeholder="e.g. Improve my maths grade before mocks" /></Field>
              </>
            )}
            {tool === 'study_plan' && (
              <>
                <Field label="Goal" htmlFor="sp-goal"><Input id="sp-goal" value={plan.goal} onChange={(e) => setPlan({ ...plan, goal: e.target.value })} maxLength={500} placeholder="e.g. Ace the chemistry mid-term" /></Field>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="Exam date (optional)" htmlFor="sp-exam"><Input id="sp-exam" type="date" min={fmt.plusDays(1)} value={plan.exam} onChange={(e) => setPlan({ ...plan, exam: e.target.value })} /></Field>
                  <Field label="Minutes per day" htmlFor="sp-daily"><Input id="sp-daily" type="number" min={15} max={600} step={15} value={plan.daily} onChange={(e) => setPlan({ ...plan, daily: e.target.value })} /></Field>
                </div>
                <div><p className="mb-2 text-sm font-medium">Topics</p><TopicList topics={plan.topics} setTopics={(t) => setPlan({ ...plan, topics: t })} /></div>
              </>
            )}
            {tool === 'breakdown' && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_160px]">
                <Field label="Topic or subtopics" htmlFor="bd-topic" hint="Separate subtopics with commas or new lines."><Textarea id="bd-topic" value={bd.topic} onChange={(e) => setBd({ ...bd, topic: e.target.value })} maxLength={1000} className="min-h-20" placeholder="e.g. Organic chemistry: alkanes, alkenes, reaction mechanisms" /></Field>
                <Field label="Total minutes" htmlFor="bd-total"><Input id="bd-total" type="number" min={15} max={2400} step={15} value={bd.total} onChange={(e) => setBd({ ...bd, total: e.target.value })} /></Field>
              </div>
            )}
            {(tool === 'questions' || tool === 'summarize') && (
              <>
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">Your notes</p>
                  <input ref={fileRef} type="file" accept=".txt,.md,.markdown,.csv,text/plain,text/markdown" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ''; }} />
                  <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}><FileUp className="size-4" /> Upload .txt / .md</Button>
                </div>
                <Textarea aria-label="Notes text" value={text} onChange={(e) => setText(e.target.value)} className="min-h-56" maxLength={60000} placeholder="Paste your notes here. PDF and Word files aren't supported for upload — copy and paste their text instead." />
                <p className="text-xs text-muted">{text.length.toLocaleString('en-US')} / 60,000 characters</p>
                {tool === 'questions' && <Field label="Number of questions" htmlFor="q-count"><Input id="q-count" type="number" min={1} max={20} value={count} onChange={(e) => setCount(e.target.value)} className="w-28" /></Field>}
              </>
            )}
            {tool === 'revision' && (
              <>
                <Field label="Start date" htmlFor="rv-start"><Input id="rv-start" type="date" value={rev.start} onChange={(e) => setRev({ ...rev, start: e.target.value })} className="w-48" /></Field>
                <div><p className="mb-2 text-sm font-medium">Topics</p><TopicList topics={rev.topics} setTopics={(t) => setRev({ ...rev, topics: t })} /></div>
              </>
            )}
            <Button onClick={generate} loading={loading} size="lg"><Sparkles className="size-4" /> Generate</Button>
          </Card>

          {loading && <Card className="p-6 text-sm text-muted" aria-live="polite">Working on it… {aiConfigured ? 'AI responses can take up to a minute.' : ''}</Card>}

          {res && r && (
            <Card className="p-5" aria-live="polite">
              <div className="mb-4 flex flex-wrap items-center gap-2"><SourceBadge res={res} />{res.notice && <span className="text-xs text-muted">{res.notice}</span>}</div>

              {r.action === 'timetable' && (
                <>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    {r.data.days.map((d) => (
                      <div key={d.weekday} className="rounded-xl border border-line p-3">
                        <p className="text-xs font-semibold tracking-wider text-subtle uppercase">{d.weekday}</p>
                        {d.blocks.length === 0 ? <p className="mt-1 text-sm text-muted">Rest day</p> : (
                          <ul className="mt-1.5 space-y-1.5 text-sm">{d.blocks.map((b, i) => <li key={i}><span className="font-medium">{b.subject}</span> <span className="text-muted">· {b.minutes}m</span>{b.focus && <span className="block text-xs text-muted">{b.focus}</span>}</li>)}</ul>
                        )}
                      </div>
                    ))}
                  </div>
                  {r.data.tips.length > 0 && <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-muted">{r.data.tips.map((t, i) => <li key={i}>{t}</li>)}</ul>}
                </>
              )}
              {r.action === 'study_plan' && (
                <>
                  <p className="text-sm">{r.data.overview}</p>
                  <ol className="mt-4 space-y-2">
                    {r.data.days.map((d) => (
                      <li key={d.day} className="rounded-xl border border-line p-3">
                        <p className="text-sm font-semibold">{/^\d{4}-\d{2}-\d{2}$/.test(d.day) ? formatDayKey(d.day, { weekday: 'long', month: 'short', day: 'numeric' }) : d.day}</p>
                        <ul className="mt-1 space-y-0.5 text-sm">{d.items.map((it, i) => <li key={i} className="flex justify-between gap-3"><span><Badge tone={it.kind === 'study' ? 'primary' : it.kind === 'revision' ? 'accent' : 'warning'} className="mr-2 py-0">{it.kind}</Badge>{it.title}</span><span className="tabular shrink-0 text-muted">{it.minutes}m</span></li>)}</ul>
                      </li>
                    ))}
                  </ol>
                  {r.data.tips.length > 0 && <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-muted">{r.data.tips.map((t, i) => <li key={i}>{t}</li>)}</ul>}
                </>
              )}
              {r.action === 'breakdown' && (
                <ol className="space-y-1.5">{r.data.tasks.map((t, i) => <li key={i} className="flex justify-between gap-3 rounded-lg bg-surface-2 px-3 py-2 text-sm"><span>{i + 1}. {t.title}</span><span className="tabular shrink-0 text-muted">{t.minutes}m</span></li>)}</ol>
              )}
              {r.action === 'questions' && (
                <ol className="space-y-3">
                  {r.data.questions.length === 0 && <li className="text-sm text-muted">Not enough text to generate questions.</li>}
                  {r.data.questions.map((q, i) => <li key={i} className="rounded-xl border border-line p-3"><p className="text-sm font-medium whitespace-pre-wrap">{i + 1}. {q.question}</p><details className="mt-1.5 text-sm text-muted"><summary className="cursor-pointer text-xs font-medium text-primary">Show answer</summary><p className="mt-1 whitespace-pre-wrap">{q.answer}</p></details></li>)}
                </ol>
              )}
              {r.action === 'summarize' && (
                <div className="space-y-4 text-sm">
                  <ul className="list-disc space-y-1.5 pl-5">{r.data.summary.map((s, i) => <li key={i}>{s}</li>)}</ul>
                  <div className="flex flex-wrap gap-1.5">{r.data.key_terms.map((t) => <Badge key={t}>{t}</Badge>)}</div>
                </div>
              )}
              {r.action === 'revision' && (
                <table className="w-full text-left text-sm">
                  <thead className="text-muted"><tr><th className="py-1.5 font-medium">Topic</th><th className="py-1.5 font-medium">Review on</th></tr></thead>
                  <tbody>{r.data.schedule.map((s) => <tr key={s.topic} className="border-t border-line align-top"><td className="py-2 pr-3 font-medium">{s.topic}</td><td className="py-2 text-muted">{s.dates.map((d) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? formatDayKey(d, { month: 'short', day: 'numeric' }) : d)).join(' · ')}</td></tr>)}</tbody>
                </table>
              )}

              <div className="mt-5 flex flex-wrap items-end gap-3 border-t border-line pt-4">
                {['timetable', 'study_plan', 'revision'].includes(r.action) && <Field label="Start time" htmlFor="save-time"><Input id="save-time" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="w-32" /></Field>}
                {r.action === 'timetable' && <Button onClick={saveTimetable} loading={saving}><CalendarPlus className="size-4" /> Add as weekly blocks</Button>}
                {r.action === 'study_plan' && <Button onClick={savePlan} loading={saving}><CalendarPlus className="size-4" /> Add to planner</Button>}
                {r.action === 'revision' && <Button onClick={saveRevision} loading={saving}><CalendarPlus className="size-4" /> Add to planner</Button>}
                {r.action === 'breakdown' && <Button onClick={saveTasks} loading={saving}><ListPlus className="size-4" /> Add as tasks</Button>}
                {r.action === 'questions' && <Button onClick={saveCards} loading={saving}><Layers className="size-4" /> Save as flashcards</Button>}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
