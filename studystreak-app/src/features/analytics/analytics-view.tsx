'use client';
import { formatDayKey } from '@/lib/client/time';
import { plural } from '@/lib/plural';
import { DownloadLink } from '@/components/app/download-link';
import { useMemo, useState } from 'react';
import { BarChart3, CheckCircle2, Clock, Download, FileJson, Flame, Printer, Target, Timer } from 'lucide-react';
import { Button, Card, CardHeader, EmptyState, PageHeader, StatCard, Tabs } from '@/components/ui';
import { MinutesBars, RankedBars, TrendLine } from '@/components/charts';
import { addDays, dayKey, formatMinutes } from '@/lib/domain/dates';
import { completionRate, dailySeries, hourOfDayProfile, monthlySeries, subjectBreakdown, weeklySeries, type SessionLite, type SubjectLite } from '@/lib/domain/analytics';

type Range = 'daily' | 'weekly' | 'monthly';
const RANGE_DAYS: Record<Range, number> = { daily: 30, weekly: 84, monthly: 365 };

export function AnalyticsView({ sessions, subjects, tasks, quizzes, timeZone, today, streak }: { sessions: SessionLite[]; subjects: SubjectLite[]; tasks: { status: string; due_at: string | null; created_at: string }[]; quizzes: { total: number; correct: number }[]; timeZone: string; today: string; streak: { current: number; longest: number } }) {
  const [range, setRange] = useState<Range>('daily');
  const from = addDays(today, -(RANGE_DAYS[range] - 1));
  const inRange = useMemo(() => sessions.filter((s) => dayKey(new Date(s.started_at), timeZone) >= from), [sessions, timeZone, from]);

  const series = useMemo(() => {
    if (range === 'daily') return dailySeries(sessions, timeZone, today, 30).map((d) => ({ ...d, label: formatDayKey(d.key, { month: 'short', day: 'numeric' }) }));
    if (range === 'weekly') return weeklySeries(sessions, timeZone, today, 12).map((d) => ({ ...d, label: `Wk ${formatDayKey(d.key, { month: 'short', day: 'numeric' })}` }));
    return monthlySeries(sessions, timeZone, today, 12).map((d) => ({ ...d, label: formatDayKey(`${d.key}-15`, { month: 'short', year: '2-digit' }) }));
  }, [range, sessions, timeZone, today]);

  const trend = useMemo(() => {
    const daily = dailySeries(sessions, timeZone, today, 66);
    return daily.slice(6).map((d, i) => ({ label: formatDayKey(d.key, { month: 'short', day: 'numeric' }), value: Math.round(daily.slice(i, i + 7).reduce((s, x) => s + x.minutes, 0) / 7) }));
  }, [sessions, timeZone, today]);

  const total = inRange.reduce((s, x) => s + x.duration_minutes, 0);
  const activeDays = new Set(inRange.map((s) => dayKey(new Date(s.started_at), timeZone))).size;
  const focus = inRange.filter((s) => s.kind === 'focus');
  const bySubject = subjectBreakdown(inRange, subjects);
  const hours = hourOfDayProfile(inRange, timeZone);
  const peak = hours.reduce((best, h) => (h.minutes > best.minutes ? h : best), hours[0]!);
  const tasksInRange = tasks.filter((t) => t.created_at.slice(0, 10) >= from);
  const completion = completionRate(tasksInRange);
  const quizTotal = quizzes.reduce((s, q) => s + q.total, 0);
  const quizCorrect = quizzes.reduce((s, q) => s + q.correct, 0);
  const rangeLabel = { daily: 'last 30 days', weekly: 'last 12 weeks', monthly: 'last 12 months' }[range];

  return (
    <div className="print:space-y-4">
      <PageHeader
        title="Study Analytics"
        description={`Your study patterns over the ${rangeLabel}.`}
        actions={
          <div className="no-print flex flex-wrap gap-2">
            <DownloadLink href="/api/v1/export?format=csv&dataset=sessions"><Download className="size-4" /> Sessions CSV</DownloadLink>
            <DownloadLink href="/api/v1/export?format=csv&dataset=tasks"><Download className="size-4" /> Tasks CSV</DownloadLink>
            <DownloadLink href="/api/v1/export?format=json"><FileJson className="size-4" /> Full backup</DownloadLink>
            <Button variant="secondary" onClick={() => window.print()}><Printer className="size-4" /> Print report</Button>
          </div>
        }
      />
      <div className="no-print mb-4"><Tabs label="Range" value={range} onChange={setRange} options={[{ value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' }]} /></div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Study time" value={formatMinutes(total)} hint={`${activeDays} active day${activeDays === 1 ? '' : 's'}`} icon={<Clock className="size-4" />} />
        <StatCard label="Daily average" value={formatMinutes(activeDays ? total / RANGE_DAYS[range] : 0)} hint={`${formatMinutes(activeDays ? total / activeDays : 0)} on days you studied`} icon={<BarChart3 className="size-4" />} />
        <StatCard label="Task completion" value={`${Math.round(completion.rate * 100)}%`} hint={`${completion.done}/${completion.total} tasks · ${completion.overdue} overdue`} icon={<CheckCircle2 className="size-4" />} />
        <StatCard label="Focus sessions" value={focus.length} hint={`Avg ${formatMinutes(focus.length ? focus.reduce((s, f) => s + f.duration_minutes, 0) / focus.length : 0)} each`} icon={<Timer className="size-4" />} />
      </div>

      {sessions.length === 0 ? (
        <Card className="mt-4"><EmptyState icon={<BarChart3 className="size-6" />} title="No study data yet" description="Complete a focus session or log study time and your charts will appear here." /></Card>
      ) : (
        <>
          <Card className="mt-4 p-5">
            <h2 className="mb-3 text-[15px] font-semibold">Minutes studied {range === 'daily' ? 'per day' : range === 'weekly' ? 'per week' : 'per month'}</h2>
            <MinutesBars data={series} height={280} ariaLabel={`Minutes studied ${range}`} />
          </Card>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title="Subject breakdown" description={`Share of study time, ${rangeLabel}`} />
              <div className="p-5">{bySubject.length ? <RankedBars rows={bySubject} /> : <p className="text-sm text-muted">No sessions in this range.</p>}</div>
            </Card>
            <Card>
              <CardHeader title="Most productive hours" description={peak.minutes ? `You study most around ${peak.label}` : 'When you study, by hour of day'} />
              <div className="p-5 pt-3"><MinutesBars data={hours} xKey="label" height={220} color="var(--chart-2)" ariaLabel="Minutes studied by hour of day" /></div>
            </Card>
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-[2fr_1fr]">
            <Card>
              <CardHeader title="Productivity trend" description="7-day rolling average of daily study time, last 60 days" />
              <div className="p-5 pt-3"><TrendLine data={trend} ariaLabel="Seven day rolling average of minutes studied" /></div>
            </Card>
            <div className="grid gap-4">
              <StatCard label="Current streak" value={plural(streak.current, 'day')} hint={`Longest ever: ${plural(streak.longest, 'day')}`} icon={<Flame className="size-4" />} />
              <StatCard label="Quiz accuracy" value={quizTotal ? `${Math.round((quizCorrect / quizTotal) * 100)}%` : '—'} hint={quizTotal ? `${quizCorrect}/${quizTotal} correct, last 90 days` : 'Take a flashcard quiz to see this'} icon={<Target className="size-4" />} />
            </div>
          </div>
          <details className="mt-4 rounded-2xl border border-line bg-surface p-5">
            <summary className="cursor-pointer text-sm font-medium">Show data table</summary>
            <table className="mt-3 w-full text-left text-sm">
              <thead className="text-muted"><tr><th className="py-1 font-medium">Period</th><th className="py-1 text-right font-medium">Minutes</th></tr></thead>
              <tbody className="tabular">{series.map((s) => <tr key={s.key} className="border-t border-line"><td className="py-1">{s.label}</td><td className="py-1 text-right">{s.minutes}</td></tr>)}</tbody>
            </table>
          </details>
        </>
      )}
    </div>
  );
}
