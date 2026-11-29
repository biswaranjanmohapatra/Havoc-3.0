'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Coffee, History, Pause, Play, RotateCcw, Save, SkipForward, Target, Timer } from 'lucide-react';
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, PageHeader, Select, Switch, Tabs } from '@/components/ui';
import { cn } from '@/lib/cn';
import { formatMinutes } from '@/lib/domain/dates';
import { DeleteButton, SubjectDot, SubjectSelect, useApi, type Subject } from '../shared';
import { useFmt } from '@/lib/client/time';

type Mode = 'focus' | 'short' | 'long';
type Session = { id: string; started_at: string; duration_minutes: number; kind: string; subject_id: string | null; notes: string };
interface Settings { focus: number; short: number; long: number }
interface TimerState { mode: Mode; running: boolean; endAt: number | null; remainingMs: number; startedAt: number | null; cycle: number; subjectId: string | null; taskId: string | null }

const STORAGE = 'ss-focus-timer';
const PRESETS = [15, 25, 45, 50, 90];

function beep() {
  try {
    const ctx = new AudioContext();
    [0, 0.25, 0.5].forEach((t) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.2);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.22);
    });
  } catch {
    /* audio unavailable */
  }
}

function restore(): { state: TimerState; settings: Settings; autoBreak: boolean } | null {
  if (typeof window === 'undefined') return null;
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE) ?? 'null');
    return saved?.state && saved?.settings ? saved : null;
  } catch {
    return null;
  }
}

const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

export function FocusRoom({ defaults, subjects, tasks, sessions, todayFocusCount, todayMinutes, target }: { defaults: Settings; subjects: Subject[]; tasks: { id: string; title: string; subject_id: string | null }[]; sessions: Session[]; todayFocusCount: number; todayMinutes: number; target: number }) {
  const { run } = useApi();
  const fmt = useFmt();
  const [saved] = useState(restore);
  const [settings, setSettings] = useState<Settings>(saved?.settings ?? defaults);
  const [autoBreak, setAutoBreak] = useState(saved?.autoBreak ?? true);
  const [state, setState] = useState<TimerState>(saved?.state ?? { mode: 'focus', running: false, endAt: null, remainingMs: defaults.focus * 60_000, startedAt: null, cycle: 0, subjectId: null, taskId: null });
  const [now, setNow] = useState(() => Date.now());
  const [custom, setCustom] = useState('');
  const saving = useRef(false);
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  useEffect(() => localStorage.setItem(STORAGE, JSON.stringify({ state, settings, autoBreak })), [state, settings, autoBreak]);


  const total = settings[state.mode] * 60_000;
  const remaining = state.running && state.endAt ? Math.max(0, state.endAt - now) : state.remainingMs;

  useEffect(() => {
    document.title = state.running ? `${clock(remaining)} · ${state.mode === 'focus' ? 'Focus' : 'Break'} · StudyStreak` : 'Focus Room · StudyStreak';
    return () => {
      document.title = 'StudyStreak';
    };
  }, [remaining, state.running, state.mode]);

  const saveFocus = useCallback(
    async (minutes: number, startedAt: number, s: TimerState) => {
      if (saving.current || minutes < 1) return;
      saving.current = true;
      await run('/api/v1/sessions', { body: { duration_minutes: Math.min(240, minutes), started_at: new Date(startedAt).toISOString(), kind: 'focus', subject_id: s.subjectId, task_id: s.taskId } }, { success: `Focus session saved · ${minutes} min` });
      saving.current = false;
    },
    [run],
  );

  const switchMode = useCallback(
    (mode: Mode, autoStart = false, cycle?: number) => {
      setState((s) => {
        const ms = settings[mode] * 60_000;
        return { ...s, mode, cycle: cycle ?? s.cycle, running: autoStart, remainingMs: ms, endAt: autoStart ? Date.now() + ms : null, startedAt: autoStart ? Date.now() : null };
      });
    },
    [settings],
  );

  // Completion runs from the timer callback (not during render).
  const complete = useCallback(() => {
    beep();
    if (state.mode === 'focus') {
      const cycle = state.cycle + 1;
      saveFocus(settings.focus, state.startedAt ?? Date.now() - total, state);
      switchMode(cycle % 4 === 0 ? 'long' : 'short', autoBreak, cycle);
    } else {
      switchMode('focus', false);
    }
  }, [state, settings.focus, total, autoBreak, saveFocus, switchMode]);
  const completeRef = useRef(complete);
  useEffect(() => {
    completeRef.current = complete;
  }, [complete]);

  useEffect(() => {
    if (!state.running || !state.endAt) return;
    const endAt = state.endAt;
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= endAt) {
        clearInterval(id);
        completeRef.current();
      }
    }, 250);
    return () => clearInterval(id);
  }, [state.running, state.endAt]);

  function start() {
    setState((s) => ({ ...s, running: true, endAt: Date.now() + s.remainingMs, startedAt: s.startedAt ?? Date.now() - (settings[s.mode] * 60_000 - s.remainingMs) }));
  }
  function pause() {
    setState((s) => ({ ...s, running: false, remainingMs: Math.max(0, (s.endAt ?? Date.now()) - Date.now()), endAt: null }));
  }
  function finishEarly() {
    const elapsedMin = Math.floor((total - remaining) / 60_000);
    if (state.mode === 'focus' && elapsedMin >= 1) saveFocus(elapsedMin, state.startedAt ?? Date.now() - elapsedMin * 60_000, state);
    switchMode(state.mode === 'focus' ? 'short' : 'focus', false, state.mode === 'focus' ? state.cycle + 1 : state.cycle);
  }
  function setFocusLength(m: number) {
    if (!Number.isInteger(m) || m < 5 || m > 120) return;
    setSettings((s) => ({ ...s, focus: m }));
    if (state.mode === 'focus' && !state.running) setState((s) => ({ ...s, remainingMs: m * 60_000, startedAt: null }));
  }

  const progress = 1 - remaining / total;
  const R = 130;
  const C = 2 * Math.PI * R;
  const focusDone = todayFocusCount;
  const selectedSubject = subjectMap.get(state.subjectId ?? '');

  return (
    <div>
      <PageHeader title="Focus Room" description="One task, one timer. Every completed focus session counts toward your streak." />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_360px]">
        <Card className="flex flex-col items-center px-4 py-8 sm:px-8">
          <Tabs label="Timer mode" value={state.mode} onChange={(m) => !state.running && switchMode(m)} options={[{ value: 'focus', label: 'Focus' }, { value: 'short', label: 'Short break' }, { value: 'long', label: 'Long break' }]} />
          <div className="relative my-8 grid place-items-center" role="timer" aria-live="off" aria-label={`${clock(remaining)} remaining`}>
            <svg viewBox="0 0 300 300" className="size-64 -rotate-90 sm:size-72">
              <circle cx="150" cy="150" r={R} fill="none" strokeWidth="12" className="stroke-surface-2" />
              <circle cx="150" cy="150" r={R} fill="none" strokeWidth="12" strokeLinecap="round" className={cn('transition-[stroke-dashoffset] duration-300', state.mode === 'focus' ? 'stroke-primary' : 'stroke-accent')} strokeDasharray={C} strokeDashoffset={C * (1 - progress)} />
            </svg>
            <div className="absolute text-center">
              <div className="tabular text-6xl font-semibold tracking-tight sm:text-7xl">{clock(remaining)}</div>
              <div className="mt-1 flex items-center justify-center gap-1.5 text-sm text-muted">
                {state.mode === 'focus' ? <><Timer className="size-4" /> Focus · round {(state.cycle % 4) + 1} of 4</> : <><Coffee className="size-4" /> {state.mode === 'short' ? 'Short' : 'Long'} break</>}
              </div>
              {selectedSubject && state.mode === 'focus' && <div className="mt-2 inline-flex items-center gap-1.5 text-xs text-muted"><SubjectDot color={selectedSubject.color} />{selectedSubject.name}</div>}
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button variant="ghost" size="icon" onClick={() => switchMode(state.mode)} aria-label="Reset timer" disabled={!state.running && remaining === total}><RotateCcw className="size-5" /></Button>
            {state.running ? (
              <Button size="lg" onClick={pause} className="min-w-36"><Pause className="size-5" /> Pause</Button>
            ) : (
              <Button size="lg" onClick={start} className="min-w-36"><Play className="size-5" /> {remaining < total ? 'Resume' : 'Start'}</Button>
            )}
            <Button variant="ghost" size="icon" onClick={finishEarly} aria-label={state.mode === 'focus' ? 'Finish early and save' : 'Skip break'} title={state.mode === 'focus' ? 'Finish early and save' : 'Skip break'}>
              {state.mode === 'focus' ? <Save className="size-5" /> : <SkipForward className="size-5" />}
            </Button>
          </div>

          <div className="mt-8 grid w-full max-w-xl gap-4 sm:grid-cols-2">
            <Field label="Subject" htmlFor="f-subject"><SubjectSelect id="f-subject" subjects={subjects} value={state.subjectId} onChange={(v) => setState((s) => ({ ...s, subjectId: v }))} /></Field>
            <Field label="Working on" htmlFor="f-task">
              <Select id="f-task" value={state.taskId ?? ''} onChange={(e) => {
                const t = tasks.find((x) => x.id === e.target.value);
                setState((s) => ({ ...s, taskId: t?.id ?? null, subjectId: t?.subject_id ?? s.subjectId }));
              }}>
                <option value="">No specific task</option>
                {tasks.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
              </Select>
            </Field>
          </div>
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-[15px] font-semibold"><Target className="size-4 text-primary" /> Today&apos;s target</h2>
              <span className="tabular text-sm text-muted">{focusDone}/{target} sessions</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5" aria-hidden>
              {Array.from({ length: Math.max(target, focusDone) }, (_, i) => (
                <span key={i} className={cn('h-3 flex-1 rounded-full', i < focusDone ? 'bg-primary' : 'bg-surface-2')} style={{ minWidth: 16 }} />
              ))}
            </div>
            <p className="mt-3 text-sm text-muted">{formatMinutes(todayMinutes)} studied today{focusDone >= target ? ' — target reached! 🎉' : ''}</p>
          </Card>

          <Card className="space-y-4 p-5">
            <h2 className="text-[15px] font-semibold">Session length</h2>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((m) => (
                <button key={m} disabled={state.running} onClick={() => setFocusLength(m)} className={cn('rounded-lg border px-3 py-1.5 text-sm font-medium disabled:opacity-50', settings.focus === m ? 'border-primary bg-primary-soft text-primary' : 'border-line hover:bg-surface-2')}>{m}m</button>
              ))}
              <form onSubmit={(e) => { e.preventDefault(); setFocusLength(Number(custom)); setCustom(''); }} className="flex gap-1">
                <Input aria-label="Custom minutes" type="number" min={5} max={120} placeholder="Custom" value={custom} onChange={(e) => setCustom(e.target.value)} className="h-9 w-24" disabled={state.running} />
              </form>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Short break" htmlFor="f-short"><Input id="f-short" type="number" min={1} max={30} value={settings.short} disabled={state.running} onChange={(e) => setSettings((s) => ({ ...s, short: Math.min(30, Math.max(1, Number(e.target.value) || 1)) }))} /></Field>
              <Field label="Long break" htmlFor="f-long"><Input id="f-long" type="number" min={5} max={60} value={settings.long} disabled={state.running} onChange={(e) => setSettings((s) => ({ ...s, long: Math.min(60, Math.max(5, Number(e.target.value) || 5)) }))} /></Field>
            </div>
            <Switch checked={autoBreak} onChange={setAutoBreak} label="Start breaks automatically" description="A long break follows every 4th focus session." />
            <Button variant="secondary" size="sm" onClick={() => run('/api/v1/profile', { method: 'PATCH', body: { focus_minutes: settings.focus, short_break_minutes: settings.short, long_break_minutes: settings.long } }, { success: 'Saved as your default' })}>Save as default</Button>
          </Card>
        </div>
      </div>

      <Card className="mt-4">
        <CardHeader title="Session history" icon={<History className="size-4" />} />
        {sessions.length === 0 ? (
          <EmptyState icon={<Timer className="size-6" />} title="No sessions yet" description="Complete a focus session and it will appear here." />
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {sessions.map((s) => {
              const sub = subjectMap.get(s.subject_id ?? '');
              return (
                <li key={s.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                  <SubjectDot color={sub?.color} />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{sub?.name ?? 'General study'}</p>
                    <p className="text-xs text-muted">{fmt.dateTime(s.started_at)}{s.notes ? ` · ${s.notes}` : ''}</p>
                  </div>
                  <Badge tone={s.kind === 'focus' ? 'primary' : 'neutral'}>{s.kind}</Badge>
                  <span className="tabular w-14 text-right font-medium">{formatMinutes(s.duration_minutes)}</span>
                  <DeleteButton label="Delete session" message="Delete this session? Its XP will be removed too." onConfirm={() => run(`/api/v1/sessions/${s.id}`, { method: 'DELETE' }, { success: 'Session deleted' })} />
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
