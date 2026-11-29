# StudyStreak — student productivity platform

StudyStreak helps students plan, focus, revise and build a daily study streak. It is a full-stack
Next.js application backed by Supabase (Auth + PostgreSQL with Row Level Security).

> This folder is a fresh application, built from scratch. The repository root contains an earlier,
> unrelated StudyStreak landing-page experiment, which is left untouched.

## Features

| Area | What you can do |
| --- | --- |
| **Dashboard** | Daily goal ring, current/longest streak, total study time, tasks completed, level & XP, 7-day chart, upcoming deadlines, today's plan, due flashcards, habits |
| **My Tasks** | Create/edit/delete, subjects, priorities, due dates, estimates, daily/weekly recurrence (next instance auto-created), list (grouped: overdue/today/next 7 days/later) and month calendar views, filters & search |
| **Study Planner** | Week view with one-off and recurring blocks (daily/weekdays/weekly), per-day time allocation, per-occurrence completion, **smart scheduling** (fits open tasks into your free time before deadlines, earliest-deadline-first then priority), **exam prep plans** (learn → spaced revision at +1/+3/+7/+14 days → timed practice) |
| **Focus Room** | Pomodoro timer (custom lengths, short/long breaks, auto-cycle every 4th), survives reloads, accurate in background tabs, link to subject/task, daily focus target, session history |
| **Habit Tracker** | Daily habits with weekly targets, 7-day check-in, streaks, 4-week completion %, 12-week streak calendar, archive, badges |
| **Analytics** | Daily (30d) / weekly (12w) / monthly (12m) charts, subject breakdown, most productive hours, 7-day rolling trend, completion rate, quiz accuracy, data table, CSV/JSON export, print report |
| **Notes** | Subject-wise notes, resource links, revision reminders, pinning, .txt/.md import, summarise & practice questions → flashcards |
| **Flashcards** | Decks, SM-2 spaced repetition (keyboard shortcuts, next-interval previews), multiple-choice quizzes, bulk import |
| **AI Study Assistant** | Weekly timetable, study plan, topic breakdown, practice questions, note summaries (paste or upload), revision schedule — each result can be saved to planner/tasks/flashcards. Works **without** an AI key using built-in generators |
| **Social** | Study groups (public or private with invite code, weekly group goal, member ranking, group challenges), study buddies (by username), weekly challenges (auto-generated every Monday), leaderboard (weekly/all-time), XP, levels and 18 achievements, optional public profile at `/u/<username>` |
| **Account** | Registration with email verification, login/logout, password reset, change password (re-authenticates), profile, time zone, goals, light/dark/system theme, privacy toggles, data export, account deletion |

## Tech stack

Next.js 16 (App Router, Turbopack) · React 19 · TypeScript · Tailwind CSS 4 · Supabase Auth + PostgreSQL
(`@supabase/ssr`) · Zod · Recharts · Lucide icons · Anthropic SDK (optional AI) · Vitest · Playwright (E2E).

## Architecture

```
src/
  app/
    page.tsx                  landing page (static)
    (auth)/                   login, register, forgot/reset password + server actions
    auth/{callback,confirm,signout}  email-link handlers (PKCE code and token_hash)
    (app)/                    protected pages; layout validates the session server-side
    api/v1/                   JSON API (all writes go through here)
    u/[username]/             opt-in public profile
  proxy.ts                    refreshes the session cookie, redirects signed-out users
  lib/
    api/handler.ts            withApi(): CSRF/origin check, body limits, Zod, auth, rate limit, safe errors
    api/resources.ts          CRUD resource registry (user_id is always injected server-side)
    validation.ts             strict Zod schemas for every write
    domain/                   pure, unit-tested logic: streaks, SM-2, scheduler, study plans, analytics, CSV, time zones
    ai/assistant.ts           Claude integration with structured output + built-in fallbacks
  features/                   client UI per feature
supabase/
  migrations/                 schema, RLS, triggers, RPCs, seed data
  tests/                      database security tests (run against a real Postgres + GoTrue)
scripts/local-supabase/       local Supabase-compatible stack (Docker) for development & E2E
e2e/                          Playwright end-to-end tests
```

Reads happen in Server Components with the user's session (RLS applies). Writes go to `/api/v1/*`.
Points, streaks, leaderboards and anything other users can see are computed **in the database** by
`SECURITY DEFINER` functions, so clients cannot forge them.

## Database

Tables: `profiles`, `subjects`, `study_tasks`, `study_sessions`, `exams`, `planner_blocks`, `study_habits`,
`habit_completions`, `study_notes`, `flashcards`, `quiz_attempts`, `xp_events`, `achievements`,
`user_achievements`, `study_groups`, `group_members`, `study_buddies`, `challenges`,
`challenge_participants`, `notifications`, `rate_limits`.

- UUID primary keys, timestamps, foreign keys, indexes on every foreign key and common query.
- **Composite foreign keys** `(id, user_id)` prevent linking your rows to someone else's subject/task/note.
- **RLS on every table.** Owner-only policies; groups visible to members (or everyone if public).
- **Column-level privileges:** clients cannot write `profiles.xp`, flashcard scheduling stats, etc.
- **Anti-farming:** XP is capped per source per day; undoing an action removes its XP; study time is
  capped at 24 h/day; habits can only be checked in for the last 7 days; only due flashcards give XP.
- Other users are only visible through RPCs that return minimal fields and honour privacy settings
  (`get_leaderboard`, `get_group_overview`, `get_buddies`, `get_public_profile`).

## Security

- Supabase Auth with email verification; sessions validated server-side with `auth.getUser()` on every
  protected page and API call (the proxy is only a first line).
- No service-role key is used anywhere in the app. Privileged operations (e.g. account deletion,
  joining by invite code) are narrowly scoped `SECURITY DEFINER` functions with a pinned `search_path`.
- CSRF: API writes require same-origin (`Origin` / `Sec-Fetch-Site`) and JSON bodies; server actions are
  origin-checked by Next.js; cookies are `SameSite=Lax`.
- Input validation with strict Zod schemas (unknown fields rejected), body size limits, safe error
  mapping (database internals are never returned).
- Rate limiting: durable per-user limits in Postgres (`check_rate_limit`) for API routes and AI; per-IP
  limits on auth forms (in addition to Supabase Auth's own limits).
- Uploads: `.txt/.md/.csv` only, ≤ 512 KB, MIME + extension + content checks (no binary/NUL, strict UTF-8);
  text is read in memory and never stored or executed.
- No open redirects (`?next=` must be a same-site path). Links in notes must be http(s) and open with
  `rel="noopener noreferrer nofollow"`. Notes render as plain text (no HTML injection).
- CSV export neutralises spreadsheet formulas. Security headers: CSP, `frame-ancestors 'none'`, HSTS,
  `nosniff`, Referrer-Policy, Permissions-Policy.

## Environment variables

| Name | Where | Required | Notes |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | client + server | yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | client + server | yes | anon/publishable key (public by design; RLS protects data) |
| `NEXT_PUBLIC_SITE_URL` | server | yes in production | e.g. `https://studystreak-havoc.vercel.app`; used in auth email links |
| `ANTHROPIC_API_KEY` | **server only** | no | enables AI; without it the assistant uses built-in generators |

Never prefix secrets with `NEXT_PUBLIC_`. `.env*` files are git-ignored.

## Setting up Supabase (production)

1. Create a Supabase project.
2. Run the SQL files in `supabase/migrations/` **in order** (SQL editor, or `supabase db push` with the CLI).
3. **Authentication → URL configuration:** Site URL `https://studystreak-havoc.vercel.app`; add
   `https://studystreak-havoc.vercel.app/**` (and `http://localhost:3000/**` for development) to Redirect URLs.
4. **Authentication → Providers → Email:** keep "Confirm email" enabled; set minimum password length to 8.
5. Recommended: configure custom SMTP (Supabase's built-in email sender is heavily rate-limited).
6. Optional, for links that work across browsers: change the *Confirm signup* template link to
   `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/dashboard` and the
   *Reset password* link to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password`.
   The default templates also work (they use `/auth/callback`).

## Local development

Requirements: Node 20.9–26 (Node 24 LTS recommended; **Node 27 is not supported by Next.js 16** and fails with `headers.hasOwnProperty is not a function`), Docker for the local stack.

```bash
npm install
bash scripts/local-supabase/up.sh        # Postgres + GoTrue + PostgREST + Mailpit; applies migrations; writes .env.local
node scripts/local-supabase/gateway.mjs   # in another terminal: Supabase-style gateway on :54321
npm run dev                               # http://localhost:3000 — verification emails at http://localhost:54324
```

## Testing

```bash
npm run typecheck
npm run lint
npm test                 # 60 unit tests (domain logic, validation, security helpers, AI fallback)
npm run test:db          # 61 database assertions: RLS isolation, privileges, XP rules, SM-2, groups, privacy
npm run build
npm run test:e2e         # Playwright: auth flow + every feature (needs the local stack and a running app)
```

## Deployment (Vercel)

The Vercel project must build this folder: set **Root Directory = `studystreak-app`**, framework
Next.js, and add the environment variables above for Production (and Preview if desired).

## Known limitations

- AI features need `ANTHROPIC_API_KEY`; without it, deterministic built-in generators are used.
- Uploads accept plain-text formats only (PDF/Word: paste the text).
- Reminders are in-app notifications generated when the app is open (no email/push delivery).
- The per-IP limiter on auth forms is per server instance; Supabase Auth's own limits are global.
- Leaderboard ranks are computed on request; for very large user bases, add a materialised view.
