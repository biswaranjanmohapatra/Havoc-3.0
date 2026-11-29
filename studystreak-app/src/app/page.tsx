import Link from 'next/link';
import {
  ArrowRight, BarChart3, Brain, CalendarClock, CheckCircle2, Flame, Layers, ListTodo, Lock, NotebookPen, Repeat, Sparkles, Timer, Trophy, Users, Download, ShieldCheck,
} from 'lucide-react';
import { Logo } from '@/components/app/logo';
import { ThemeToggle } from '@/components/app/theme-toggle';

const features = [
  { icon: ListTodo, title: 'Task manager', body: 'Subjects, priorities, due dates and recurring tasks — in a list or on a calendar.' },
  { icon: CalendarClock, title: 'Smart planner', body: 'Auto-schedule tasks into your free time before each deadline, and generate exam prep plans.' },
  { icon: Timer, title: 'Focus room', body: 'A Pomodoro timer with custom lengths, breaks, daily targets and a history of every session.' },
  { icon: Repeat, title: 'Habit tracker', body: 'Daily habits with streak calendars, completion rates and badges that reward consistency.' },
  { icon: BarChart3, title: 'Study analytics', body: 'Daily, weekly and monthly charts, subject breakdowns and your most productive hours. Export to CSV.' },
  { icon: Layers, title: 'Flashcards & quizzes', body: 'Spaced repetition (SM-2) schedules each card for the moment you are about to forget it.' },
  { icon: Sparkles, title: 'AI study assistant', body: 'Timetables, study plans, topic breakdowns, practice questions and note summaries.' },
  { icon: Users, title: 'Study together', body: 'Groups, study buddies, weekly challenges and an opt-in leaderboard with XP and achievements.' },
];

function PreviewCard() {
  const week = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  return (
    <div className="relative mx-auto w-full max-w-md lg:max-w-none" aria-hidden>
      <div className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-[radial-gradient(ellipse_at_top_right,var(--primary-soft),transparent_65%)]" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-5">
        <div className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:col-span-3 animate-rise">
          <div className="flex items-center justify-between text-sm text-muted">
            <span>Current streak</span>
            <Flame className="size-4 text-primary animate-flicker" />
          </div>
          <div className="mt-2 font-display text-5xl font-semibold">12 <span className="text-2xl text-muted">days</span></div>
          <div className="mt-4 flex gap-1.5">
            {week.map((d, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
                <div className={`h-8 w-full rounded-md ${i < 6 ? 'bg-primary' : 'border border-dashed border-line-strong'}`} style={{ opacity: i < 6 ? 0.45 + i * 0.1 : 1 }} />
                <span className="text-[10px] text-subtle">{d}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="grid place-items-center rounded-2xl border border-line bg-surface p-5 shadow-card sm:col-span-2 animate-rise [animation-delay:120ms]">
          <div className="relative grid size-28 place-items-center">
            <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
              <circle cx="50" cy="50" r="44" strokeWidth="8" fill="none" className="stroke-surface-2" />
              <circle cx="50" cy="50" r="44" strokeWidth="8" fill="none" strokeLinecap="round" className="stroke-primary" strokeDasharray="276" strokeDashoffset="90" />
            </svg>
            <div className="text-center">
              <div className="tabular text-2xl font-semibold">16:42</div>
              <div className="text-[11px] text-muted">Focus</div>
            </div>
          </div>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:col-span-5 animate-rise [animation-delay:240ms]">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-sm font-semibold">Today&apos;s plan</span>
            <span className="text-xs text-muted">2h 10m planned</span>
          </div>
          {[
            ['16:30', 'Organic chemistry — reaction mechanisms', '#257de0', true],
            ['17:30', 'Flashcards: 24 due', '#00b894', false],
            ['18:15', 'Essay outline: The Cold War', '#f47230', false],
          ].map(([time, label, color, done]) => (
            <div key={label as string} className="flex items-center gap-3 border-t border-line py-2.5 text-sm first:border-t-0">
              <span className="tabular w-11 text-xs text-subtle">{time}</span>
              <span className="h-5 w-1 rounded-full" style={{ background: color as string }} />
              <span className={done ? 'text-muted line-through' : ''}>{label}</span>
              {done && <CheckCircle2 className="ml-auto size-4 text-accent" />}
            </div>
          ))}
        </div>
      </div>
      <p className="mt-3 text-center text-xs text-subtle">Illustrative preview</p>
    </div>
  );
}

export default function Landing() {
  return (
    <div className="overflow-x-clip">
      <header className="sticky top-0 z-40 border-b border-line/60 bg-bg/80 backdrop-blur-lg">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Logo />
          <nav className="hidden items-center gap-7 text-sm text-muted md:flex" aria-label="Main">
            <a href="#features" className="hover:text-fg">Features</a>
            <a href="#how" className="hover:text-fg">How it works</a>
            <a href="#privacy" className="hover:text-fg">Privacy</a>
          </nav>
          <div className="flex items-center gap-1.5">
            <ThemeToggle />
            <Link href="/login" className="hidden rounded-lg px-3 py-2 text-sm font-medium text-muted hover:text-fg sm:block">Log in</Link>
            <Link href="/register" className="inline-flex h-9 items-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-fg hover:bg-primary-hover">Get started</Link>
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-14 px-5 pt-16 pb-20 lg:grid-cols-2 lg:pt-24">
          <div className="animate-rise">
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-muted">
              <Flame className="size-3.5 text-primary" /> Free for students
            </span>
            <h1 className="mt-6 font-display text-[44px] leading-[1.05] font-semibold tracking-tight sm:text-6xl">
              Small sessions.<br />
              <span className="text-primary">Unbroken streaks.</span><br />
              Better grades.
            </h1>
            <p className="mt-6 max-w-lg text-lg text-muted">
              StudyStreak brings your tasks, timetable, focus timer, habits, notes and flashcards into one calm place — and turns
              studying a little every day into a streak you won&apos;t want to break.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/register" className="inline-flex h-12 items-center gap-2 rounded-xl bg-primary px-6 font-medium text-primary-fg shadow-sm hover:bg-primary-hover">
                Start your streak <ArrowRight className="size-4" />
              </Link>
              <Link href="/login" className="inline-flex h-12 items-center rounded-xl border border-line-strong bg-surface px-6 font-medium hover:bg-surface-2">
                I already have an account
              </Link>
            </div>
          </div>
          <PreviewCard />
        </section>

        <section id="features" className="border-y border-line bg-surface/60 py-20">
          <div className="mx-auto max-w-6xl px-5">
            <h2 className="max-w-2xl font-display text-4xl font-semibold tracking-tight">Everything a study session needs. Nothing it doesn&apos;t.</h2>
            <p className="mt-3 max-w-2xl text-muted">Every tool shares the same subjects and feeds the same streak, so planning, doing and reviewing stay connected.</p>
            <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
              {features.map(({ icon: Icon, title, body }) => (
                <div key={title} className="bg-surface p-6">
                  <Icon className="size-6 text-primary" />
                  <h3 className="mt-4 font-semibold">{title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="how" className="mx-auto max-w-6xl px-5 py-20">
          <h2 className="font-display text-4xl font-semibold tracking-tight">How it works</h2>
          <ol className="mt-10 grid gap-6 md:grid-cols-3">
            {[
              [NotebookPen, 'Plan', 'Add your subjects, tasks and exam dates. Let the planner fit them into the time you actually have.'],
              [Brain, 'Focus', 'Start a focus session. Every minute counts toward your daily goal, your streak and your XP.'],
              [Trophy, 'Review', 'Revise with spaced-repetition flashcards, check your analytics and climb your group leaderboard.'],
            ].map(([Icon, title, body], i) => {
              const I = Icon as typeof Brain;
              return (
                <li key={title as string} className="rounded-2xl border border-line bg-surface p-6">
                  <div className="flex items-center gap-3">
                    <span className="grid size-9 place-items-center rounded-full bg-primary-soft font-display text-lg font-semibold text-primary">{i + 1}</span>
                    <I className="size-5 text-muted" />
                  </div>
                  <h3 className="mt-5 text-lg font-semibold">{title as string}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{body as string}</p>
                </li>
              );
            })}
          </ol>
        </section>

        <section id="privacy" className="mx-auto max-w-6xl px-5 pb-20">
          <div className="grid gap-8 rounded-3xl bg-fg p-8 text-bg sm:p-12 lg:grid-cols-2">
            <div>
              <h2 className="font-display text-4xl font-semibold tracking-tight">Private by default.</h2>
              <p className="mt-3 opacity-75">Your notes, tasks and study history belong to you. Social features are opt-in, and you can export or delete everything at any time.</p>
            </div>
            <ul className="grid gap-4 text-sm sm:grid-cols-2">
              {[
                [Lock, 'Row-level security', 'The database only ever returns your own rows.'],
                [ShieldCheck, 'Opt-in sharing', 'Public profile and leaderboard visibility are your choice.'],
                [Download, 'Export anytime', 'Download CSV reports or a full JSON backup.'],
                [Sparkles, 'AI is optional', 'Every assistant tool also works without AI.'],
              ].map(([Icon, t, b]) => {
                const I = Icon as typeof Lock;
                return (
                  <li key={t as string} className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10 dark:bg-black/5 dark:ring-black/10">
                    <I className="size-5 text-primary" />
                    <div className="mt-2 font-semibold">{t as string}</div>
                    <div className="mt-0.5 opacity-70">{b as string}</div>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        <section className="mx-auto max-w-3xl px-5 pb-24 text-center">
          <Flame className="mx-auto size-10 text-primary animate-flicker" />
          <h2 className="mt-4 font-display text-4xl font-semibold tracking-tight">Day one starts today.</h2>
          <p className="mt-3 text-muted">Create a free account in under a minute.</p>
          <Link href="/register" className="mt-7 inline-flex h-12 items-center gap-2 rounded-xl bg-primary px-6 font-medium text-primary-fg hover:bg-primary-hover">
            Create my account <ArrowRight className="size-4" />
          </Link>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-sm text-muted sm:flex-row">
          <Logo />
          <p>© {new Date().getFullYear()} StudyStreak · Built by Team Havoc</p>
        </div>
      </footer>
    </div>
  );
}
