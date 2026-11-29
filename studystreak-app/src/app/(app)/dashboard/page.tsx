import type { Metadata } from 'next';
import Link from 'next/link';
import { AlarmClock, ArrowRight, CalendarClock, CheckCircle2, Clock, Flame, Layers, Repeat, Sparkles, Timer, Trophy } from 'lucide-react';
import { Badge, Card, CardHeader, EmptyState, ProgressBar, ProgressRing, StatCard } from '@/components/ui';
import { getSubjects, requireUser } from '@/lib/data';
import { requestTime } from '@/lib/time';
import { plural } from '@/lib/plural';
import { dayKey, formatMinutes } from '@/lib/domain/dates';
import { dailySeries } from '@/lib/domain/analytics';
import { levelProgress } from '@/lib/domain/levels';
import { expandBlocks, formatMinuteOfDay, type PlannerBlock } from '@/lib/domain/planner';
import { LogSessionButton } from '@/features/dashboard/log-session';
import { QuickAddTask, WeeklyChart } from '@/features/dashboard/widgets';

export const metadata: Metadata = { title: 'Dashboard' };

const PRIORITY_TONE = { urgent: 'danger', high: 'warning', medium: 'primary', low: 'neutral' } as const;

function greeting(tz: string) {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, profile, today } = await requireUser();
  const subjects = await getSubjects();
  const tz = profile.timezone;
  const t = requestTime();
  const weekAgo = t.daysAgoIso(8);
  const weekStartIso = t.daysAgoIso(7);

  const [sessionsRes, statsRes, upcomingRes, doneWeekRes, overdueRes, blocksRes, dueCardsRes, habitsRes, completionsRes] = await Promise.all([
    supabase.from('study_sessions').select('started_at, duration_minutes, subject_id, kind').gte('started_at', weekAgo),
    supabase.rpc('get_my_stats'),
    supabase.from('study_tasks').select('id, title, due_at, priority, subject_id').neq('status', 'done').not('due_at', 'is', null).gte('due_at', t.iso).order('due_at').limit(6),
    supabase.from('study_tasks').select('id', { count: 'exact', head: true }).eq('status', 'done').gte('completed_at', weekStartIso),
    supabase.from('study_tasks').select('id', { count: 'exact', head: true }).neq('status', 'done').lt('due_at', t.iso),
    supabase.from('planner_blocks').select('*').or(`recurrence.neq.none,and(starts_at.gte.${t.daysAgoIso(1)},starts_at.lt.${t.daysAheadIso(2)})`),
    supabase.from('flashcards').select('id', { count: 'exact', head: true }).lte('due_at', t.iso),
    supabase.from('study_habits').select('id', { count: 'exact', head: true }).eq('archived', false),
    supabase.from('habit_completions').select('id', { count: 'exact', head: true }).eq('completed_on', today),
  ]);

  const sessions = sessionsRes.data ?? [];
  const stats = (statsRes.data ?? {}) as Record<string, number>;
  const week = dailySeries(sessions, tz, today, 7).map((d) => ({ ...d, label: new Date(`${d.key}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }) }));
  const todayMinutes = sessions.filter((s) => dayKey(new Date(s.started_at), tz) === today).reduce((sum, s) => sum + s.duration_minutes, 0);
  const weekMinutes = week.reduce((s, d) => s + d.minutes, 0);
  const goal = profile.daily_goal_minutes;
  const lp = levelProgress(profile.xp);
  const subjectById = new Map(subjects.map((s) => [s.id, s]));
  const todaysPlan = expandBlocks((blocksRes.data ?? []) as PlannerBlock[], today, 1, tz);
  const daysAtGoal = week.filter((d) => d.minutes >= goal).length;
  const name = profile.display_name.split(' ')[0] || 'there';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-muted">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: tz })}</p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight sm:text-[34px]">{greeting(tz)}, {name}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <LogSessionButton subjects={subjects} />
          <QuickAddTask subjects={subjects} />
          <Link href="/focus" className="inline-flex h-10 items-center gap-2 rounded-xl bg-fg px-4 text-sm font-medium text-bg hover:opacity-90"><Timer className="size-4" /> Start focus</Link>
        </div>
      </div>

      {sp.password === 'updated' && <div role="status" className="rounded-xl bg-accent-soft px-4 py-3 text-sm text-accent">Your password has been updated.</div>}
      {subjects.length === 0 && (
        <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Sparkles className="mt-0.5 size-5 text-primary" />
            <div>
              <p className="font-medium">Welcome to StudyStreak! Start by adding your subjects.</p>
              <p className="text-sm text-muted">They colour-code your tasks, sessions and analytics.</p>
            </div>
          </div>
          <Link href="/tasks?subjects=1" className="inline-flex h-9 items-center gap-1 rounded-xl bg-primary px-4 text-sm font-medium text-primary-fg">Add subjects <ArrowRight className="size-4" /></Link>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,340px)_1fr]">
        <Card className="flex flex-col items-center justify-center gap-4 p-6 text-center">
          <ProgressRing value={todayMinutes / goal} size={168} stroke={14} label={`${todayMinutes} of ${goal} minutes studied today`}>
            <div>
              <div className="tabular text-3xl font-semibold">{formatMinutes(todayMinutes)}</div>
              <div className="text-xs text-muted">of {formatMinutes(goal)} goal</div>
            </div>
          </ProgressRing>
          <div>
            <p className="font-semibold">{todayMinutes >= goal ? 'Daily goal reached — great work!' : `${formatMinutes(goal - todayMinutes)} to go today`}</p>
            <p className="text-sm text-muted">Goal met on {daysAtGoal} of the last 7 days</p>
          </div>
        </Card>
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          <StatCard label="Current streak" value={<span className="flex items-center gap-2">{stats.streak_days ?? 0}<Flame className="size-6 text-primary" /></span>} hint={`Longest: ${plural(stats.longest_streak ?? 0, 'day')}`} icon={<Flame className="size-4" />} />
          <StatCard label="Total study time" value={formatMinutes(stats.study_minutes ?? 0)} hint={`${formatMinutes(weekMinutes)} this week`} icon={<Clock className="size-4" />} />
          <StatCard label="Tasks completed" value={stats.tasks_completed ?? 0} hint={`${doneWeekRes.count ?? 0} this week${overdueRes.count ? ` · ${overdueRes.count} overdue` : ''}`} icon={<CheckCircle2 className="size-4" />} />
          <StatCard label={`Level ${lp.level}`} value={`${profile.xp} XP`} hint={<ProgressBar value={lp.current} max={lp.needed} label="Progress to next level" className="mt-1.5 h-1.5" />} icon={<Trophy className="size-4" />} />
          <Card className="col-span-2 p-5 xl:col-span-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[15px] font-semibold">Weekly progress</h2>
              <Link href="/analytics" className="text-sm font-medium text-primary hover:underline">Analytics</Link>
            </div>
            <WeeklyChart data={week} />
          </Card>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader title="Upcoming deadlines" icon={<AlarmClock className="size-4" />} action={<Link href="/tasks" className="text-sm font-medium text-primary hover:underline">All tasks</Link>} />
          {(upcomingRes.data ?? []).length === 0 ? (
            <EmptyState icon={<CheckCircle2 className="size-6" />} title="Nothing due" description="Tasks with a due date will show up here." />
          ) : (
            <ul className="mt-3 divide-y divide-line px-5 pb-3">
              {(upcomingRes.data ?? []).map((t) => (
                <li key={t.id} className="flex items-center gap-3 py-3">
                  <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: subjectById.get(t.subject_id ?? '')?.color ?? 'var(--border-strong)' }} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{t.title}</p>
                    <p className="text-xs text-muted">{new Date(t.due_at!).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: tz })}</p>
                  </div>
                  <Badge tone={PRIORITY_TONE[t.priority as keyof typeof PRIORITY_TONE]}>{t.priority}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Today's plan" icon={<CalendarClock className="size-4" />} action={<Link href="/planner" className="text-sm font-medium text-primary hover:underline">Planner</Link>} />
          {todaysPlan.length === 0 ? (
            <EmptyState icon={<CalendarClock className="size-6" />} title="No study blocks today" description="Plan your day, or let the planner auto-schedule your tasks." />
          ) : (
            <ul className="mt-3 divide-y divide-line px-5 pb-3">
              {todaysPlan.map((o) => (
                <li key={`${o.block.id}-${o.day}`} className="flex items-center gap-3 py-3">
                  <span className="tabular w-11 text-xs text-subtle">{formatMinuteOfDay(o.minuteOfDay)}</span>
                  <span className="h-6 w-1 rounded-full" style={{ background: subjectById.get(o.block.subject_id ?? '')?.color ?? 'var(--primary)' }} />
                  <span className={`min-w-0 flex-1 truncate text-sm ${o.completed ? 'text-muted line-through' : 'font-medium'}`}>{o.block.title}</span>
                  <span className="text-xs text-muted">{formatMinutes(o.block.duration_minutes)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="grid grid-cols-1 gap-4">
          <Link href="/flashcards" className="group">
            <Card className="flex items-center gap-4 p-5 transition-colors group-hover:border-line-strong">
              <div className="grid size-11 place-items-center rounded-xl bg-accent-soft text-accent"><Layers className="size-5" /></div>
              <div className="flex-1">
                <p className="font-semibold">{dueCardsRes.count ?? 0} flashcards due</p>
                <p className="text-sm text-muted">{(dueCardsRes.count ?? 0) > 0 ? 'Review them while they’re fresh' : 'You’re all caught up'}</p>
              </div>
              <ArrowRight className="size-4 text-subtle" />
            </Card>
          </Link>
          <Link href="/habits" className="group">
            <Card className="flex items-center gap-4 p-5 transition-colors group-hover:border-line-strong">
              <div className="grid size-11 place-items-center rounded-xl bg-primary-soft text-primary"><Repeat className="size-5" /></div>
              <div className="flex-1">
                <p className="font-semibold">{completionsRes.count ?? 0} / {habitsRes.count ?? 0} habits done today</p>
                <ProgressBar value={completionsRes.count ?? 0} max={Math.max(1, habitsRes.count ?? 0)} label="Habits completed today" tone="accent" className="mt-2" />
              </div>
              <ArrowRight className="size-4 text-subtle" />
            </Card>
          </Link>
          <Link href="/assistant" className="group">
            <Card className="flex items-center gap-4 p-5 transition-colors group-hover:border-line-strong">
              <div className="grid size-11 place-items-center rounded-xl bg-surface-2 text-fg"><Sparkles className="size-5" /></div>
              <div className="flex-1">
                <p className="font-semibold">Plan with the assistant</p>
                <p className="text-sm text-muted">Timetables, exam plans and practice questions</p>
              </div>
              <ArrowRight className="size-4 text-subtle" />
            </Card>
          </Link>
        </div>
      </div>
    </div>
  );
}
