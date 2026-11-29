-- StudyStreak: core schema
-- Every user-owned table carries user_id and is protected by Row Level Security.
-- Cross-table references use composite foreign keys (id, user_id) so a user can never
-- attach their rows to another user's subject, task, habit or note.

set check_function_bodies = off;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles (1:1 with auth.users, created by trigger on sign-up)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text unique check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null default '' check (char_length(display_name) <= 60),
  bio text not null default '' check (char_length(bio) <= 280),
  school text not null default '' check (char_length(school) <= 100),
  timezone text not null default 'UTC' check (char_length(timezone) <= 64),
  daily_goal_minutes integer not null default 120 check (daily_goal_minutes between 10 and 960),
  focus_minutes integer not null default 25 check (focus_minutes between 5 and 120),
  short_break_minutes integer not null default 5 check (short_break_minutes between 1 and 30),
  long_break_minutes integer not null default 15 check (long_break_minutes between 5 and 60),
  daily_focus_target integer not null default 4 check (daily_focus_target between 1 and 20),
  is_public boolean not null default false,
  show_on_leaderboard boolean not null default true,
  theme text not null default 'system' check (theme in ('light', 'dark', 'system')),
  xp integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- subjects
-- ---------------------------------------------------------------------------
create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  color text not null default '#f97316' check (color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index subjects_user_name_key on public.subjects (user_id, lower(name));

-- ---------------------------------------------------------------------------
-- study_tasks
-- ---------------------------------------------------------------------------
create table public.study_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  subject_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  description text not null default '' check (char_length(description) <= 5000),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'done')),
  due_at timestamptz,
  estimated_minutes integer check (estimated_minutes between 5 and 1440),
  recurrence text not null default 'none' check (recurrence in ('none', 'daily', 'weekly')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (subject_id, user_id) references public.subjects (id, user_id) on delete set null (subject_id)
);
create index study_tasks_user_status_due_idx on public.study_tasks (user_id, status, due_at);
create index study_tasks_subject_idx on public.study_tasks (subject_id);
create trigger study_tasks_updated_at before update on public.study_tasks
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- study_sessions (completed study time; feeds streaks, analytics and XP)
-- ---------------------------------------------------------------------------
create table public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  subject_id uuid,
  task_id uuid,
  kind text not null default 'focus' check (kind in ('focus', 'manual')),
  duration_minutes integer not null check (duration_minutes between 1 and 240),
  started_at timestamptz not null,
  notes text not null default '' check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  check (started_at <= now() + interval '5 minutes'),
  foreign key (subject_id, user_id) references public.subjects (id, user_id) on delete set null (subject_id),
  foreign key (task_id, user_id) references public.study_tasks (id, user_id) on delete set null (task_id)
);
create index study_sessions_user_started_idx on public.study_sessions (user_id, started_at desc);
create index study_sessions_subject_idx on public.study_sessions (subject_id);
create index study_sessions_task_idx on public.study_sessions (task_id);

-- ---------------------------------------------------------------------------
-- exams + planner_blocks (study planner)
-- ---------------------------------------------------------------------------
create table public.exams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  subject_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  exam_date date not null,
  topics text[] not null default '{}' check (cardinality(topics) <= 50),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (subject_id, user_id) references public.subjects (id, user_id) on delete set null (subject_id)
);
create index exams_user_date_idx on public.exams (user_id, exam_date);

create table public.planner_blocks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  subject_id uuid,
  task_id uuid,
  exam_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  kind text not null default 'study' check (kind in ('study', 'revision', 'practice', 'break')),
  starts_at timestamptz not null,
  duration_minutes integer not null check (duration_minutes between 5 and 600),
  recurrence text not null default 'none' check (recurrence in ('none', 'daily', 'weekdays', 'weekly')),
  completed_dates date[] not null default '{}' check (cardinality(completed_dates) <= 400),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (subject_id, user_id) references public.subjects (id, user_id) on delete set null (subject_id),
  foreign key (task_id, user_id) references public.study_tasks (id, user_id) on delete set null (task_id),
  foreign key (exam_id, user_id) references public.exams (id, user_id) on delete cascade
);
create index planner_blocks_user_starts_idx on public.planner_blocks (user_id, starts_at);
create index planner_blocks_exam_idx on public.planner_blocks (exam_id);
create index planner_blocks_subject_idx on public.planner_blocks (subject_id);
create index planner_blocks_task_idx on public.planner_blocks (task_id);
create trigger planner_blocks_updated_at before update on public.planner_blocks
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- habits
-- ---------------------------------------------------------------------------
create table public.study_habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  icon text not null default 'target' check (icon ~ '^[a-z-]{1,30}$'),
  color text not null default '#14b8a6' check (color ~ '^#[0-9a-fA-F]{6}$'),
  target_days_per_week integer not null default 7 check (target_days_per_week between 1 and 7),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create index study_habits_user_idx on public.study_habits (user_id, archived);

create table public.habit_completions (
  id uuid primary key default gen_random_uuid(),
  habit_id uuid not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  completed_on date not null,
  created_at timestamptz not null default now(),
  unique (habit_id, completed_on),
  foreign key (habit_id, user_id) references public.study_habits (id, user_id) on delete cascade
);
create index habit_completions_user_date_idx on public.habit_completions (user_id, completed_on desc);

-- ---------------------------------------------------------------------------
-- notes, flashcards, quiz attempts
-- ---------------------------------------------------------------------------
create table public.study_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  subject_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  content text not null default '' check (char_length(content) <= 100000),
  resources jsonb not null default '[]'::jsonb
    check (jsonb_typeof(resources) = 'array' and jsonb_array_length(resources) <= 30),
  review_at date,
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (subject_id, user_id) references public.subjects (id, user_id) on delete set null (subject_id)
);
create index study_notes_user_updated_idx on public.study_notes (user_id, updated_at desc);
create index study_notes_subject_idx on public.study_notes (subject_id);
create index study_notes_review_idx on public.study_notes (user_id, review_at) where review_at is not null;
create trigger study_notes_updated_at before update on public.study_notes
  for each row execute function public.set_updated_at();

create table public.flashcards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  subject_id uuid,
  note_id uuid,
  deck text not null default 'General' check (char_length(btrim(deck)) between 1 and 60),
  front text not null check (char_length(btrim(front)) between 1 and 1000),
  back text not null check (char_length(btrim(back)) between 1 and 2000),
  ease_factor numeric(4, 2) not null default 2.50 check (ease_factor between 1.30 and 3.50),
  interval_days integer not null default 0 check (interval_days between 0 and 3650),
  repetitions integer not null default 0 check (repetitions >= 0),
  due_at timestamptz not null default now(),
  last_reviewed_at timestamptz,
  review_count integer not null default 0,
  correct_count integer not null default 0,
  created_at timestamptz not null default now(),
  foreign key (subject_id, user_id) references public.subjects (id, user_id) on delete set null (subject_id),
  foreign key (note_id, user_id) references public.study_notes (id, user_id) on delete set null (note_id)
);
create index flashcards_user_due_idx on public.flashcards (user_id, due_at);
create index flashcards_subject_idx on public.flashcards (subject_id);
create index flashcards_note_idx on public.flashcards (note_id);

create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  subject_id uuid,
  deck text,
  total integer not null check (total between 1 and 100),
  correct integer not null check (correct >= 0),
  created_at timestamptz not null default now(),
  check (correct <= total),
  foreign key (subject_id, user_id) references public.subjects (id, user_id) on delete set null (subject_id)
);
create index quiz_attempts_user_idx on public.quiz_attempts (user_id, created_at desc);
create index quiz_attempts_subject_idx on public.quiz_attempts (subject_id);

-- ---------------------------------------------------------------------------
-- gamification: XP ledger, achievements
-- ---------------------------------------------------------------------------
create table public.xp_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  source text not null check (char_length(source) <= 40),
  amount integer not null,
  created_at timestamptz not null default now()
);
create index xp_events_user_created_idx on public.xp_events (user_id, created_at desc);
create index xp_events_created_idx on public.xp_events (created_at);

create table public.achievements (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]{2,40}$'),
  name text not null,
  description text not null,
  icon text not null default 'award',
  xp_reward integer not null default 0 check (xp_reward >= 0),
  metric text not null check (metric in (
    'study_minutes', 'session_count', 'focus_sessions', 'tasks_completed', 'streak_days',
    'habit_checkins', 'cards_reviewed', 'challenges_completed', 'groups_joined', 'level')),
  threshold integer not null check (threshold > 0),
  sort_order integer not null default 0
);

create table public.user_achievements (
  user_id uuid not null references public.profiles (id) on delete cascade,
  achievement_id uuid not null references public.achievements (id) on delete cascade,
  earned_at timestamptz not null default now(),
  primary key (user_id, achievement_id)
);
create index user_achievements_achievement_idx on public.user_achievements (achievement_id);

-- ---------------------------------------------------------------------------
-- social: groups, buddies, challenges
-- ---------------------------------------------------------------------------
create table public.study_groups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 60),
  description text not null default '' check (char_length(description) <= 500),
  is_public boolean not null default false,
  invite_code text not null unique
    default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)
    check (invite_code ~ '^[a-z0-9]{8,16}$'),
  weekly_goal_minutes integer not null default 600 check (weekly_goal_minutes between 30 and 10000),
  created_at timestamptz not null default now()
);
create index study_groups_owner_idx on public.study_groups (owner_id);
create index study_groups_public_idx on public.study_groups (is_public) where is_public;

create table public.group_members (
  group_id uuid not null references public.study_groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index group_members_user_idx on public.group_members (user_id);

create table public.study_buddies (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  check (requester_id <> addressee_id)
);
create unique index study_buddies_pair_key on public.study_buddies
  (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index study_buddies_addressee_idx on public.study_buddies (addressee_id);

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  code text unique,
  title text not null check (char_length(btrim(title)) between 2 and 100),
  description text not null default '' check (char_length(description) <= 500),
  metric text not null check (metric in (
    'study_minutes', 'tasks_completed', 'habit_checkins', 'cards_reviewed', 'focus_sessions')),
  target integer not null check (target > 0),
  xp_reward integer not null default 50 check (xp_reward between 0 and 1000),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  group_id uuid references public.study_groups (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index challenges_window_idx on public.challenges (starts_at, ends_at);
create index challenges_group_idx on public.challenges (group_id);
create index challenges_created_by_idx on public.challenges (created_by);

create table public.challenge_participants (
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  completed_at timestamptz,
  primary key (challenge_id, user_id)
);
create index challenge_participants_user_idx on public.challenge_participants (user_id);

-- ---------------------------------------------------------------------------
-- notifications + rate limits
-- ---------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type in ('deadline', 'revision', 'flashcards', 'achievement', 'buddy', 'challenge', 'system')),
  title text not null check (char_length(title) <= 160),
  body text not null default '' check (char_length(body) <= 500),
  link text check (link is null or link ~ '^/[A-Za-z0-9/_?=&.-]*$'),
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);

create table public.rate_limits (
  user_id uuid not null references public.profiles (id) on delete cascade,
  bucket text not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (user_id, bucket, window_start)
);
