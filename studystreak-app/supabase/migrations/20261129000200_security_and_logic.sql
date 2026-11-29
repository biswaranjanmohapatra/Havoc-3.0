-- StudyStreak: privileges, Row Level Security, triggers and RPC functions.
--
-- Principles
--  * anon gets nothing except reading the achievement catalogue and public profiles (via RPC).
--  * authenticated users can only see and change their own rows (RLS on every table).
--  * Columns that drive XP, streaks or leaderboards are not writable by clients; they are
--    maintained by SECURITY DEFINER triggers/functions with a pinned, empty search_path.
--  * Other users' data is only reachable through RPCs that return a minimal set of fields
--    and respect each user's privacy settings.

-- ===========================================================================
-- 1. Privileges
-- ===========================================================================
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

grant usage on schema public to anon, authenticated;

-- profiles: read own row; update only preference/profile columns (never xp or id)
grant select on public.profiles to authenticated;
grant update (username, display_name, bio, school, timezone, daily_goal_minutes, focus_minutes,
  short_break_minutes, long_break_minutes, daily_focus_target, is_public, show_on_leaderboard, theme)
  on public.profiles to authenticated;

grant select, insert, update, delete on public.subjects to authenticated;
grant select, insert, update, delete on public.study_tasks to authenticated;
grant select, insert, delete on public.study_sessions to authenticated; -- sessions are an immutable log
grant select, insert, update, delete on public.exams to authenticated;
grant select, insert, update, delete on public.planner_blocks to authenticated;
grant select, insert, update, delete on public.study_habits to authenticated;
grant select, insert, delete on public.habit_completions to authenticated;
grant select, insert, update, delete on public.study_notes to authenticated;
grant select, delete on public.flashcards to authenticated;
grant insert (user_id, subject_id, note_id, deck, front, back) on public.flashcards to authenticated;
grant update (subject_id, note_id, deck, front, back) on public.flashcards to authenticated;
grant select, insert on public.quiz_attempts to authenticated;
grant select on public.xp_events to authenticated;
grant select on public.achievements to anon, authenticated;
grant select on public.user_achievements to authenticated;
grant select, insert, delete on public.study_groups to authenticated;
grant update (name, description, is_public, weekly_goal_minutes) on public.study_groups to authenticated;
grant select, insert, delete on public.group_members to authenticated;
grant select, delete on public.study_buddies to authenticated;
grant update (status) on public.study_buddies to authenticated;
grant select on public.challenges to authenticated;
grant insert (title, description, metric, target, xp_reward, starts_at, ends_at, group_id, created_by)
  on public.challenges to authenticated;
grant delete on public.challenges to authenticated;
grant select, insert, delete on public.challenge_participants to authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
-- rate_limits: no client access at all

-- ===========================================================================
-- 2. Row Level Security
-- ===========================================================================
alter table public.profiles enable row level security;
alter table public.subjects enable row level security;
alter table public.study_tasks enable row level security;
alter table public.study_sessions enable row level security;
alter table public.exams enable row level security;
alter table public.planner_blocks enable row level security;
alter table public.study_habits enable row level security;
alter table public.habit_completions enable row level security;
alter table public.study_notes enable row level security;
alter table public.flashcards enable row level security;
alter table public.quiz_attempts enable row level security;
alter table public.xp_events enable row level security;
alter table public.achievements enable row level security;
alter table public.user_achievements enable row level security;
alter table public.study_groups enable row level security;
alter table public.group_members enable row level security;
alter table public.study_buddies enable row level security;
alter table public.challenges enable row level security;
alter table public.challenge_participants enable row level security;
alter table public.notifications enable row level security;
alter table public.rate_limits enable row level security;

-- Membership helper (SECURITY DEFINER avoids recursive RLS on group_members).
create or replace function public.is_group_member(p_group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.group_members m
    where m.group_id = p_group and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.is_group_owner(p_group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.study_groups g
    where g.id = p_group and g.owner_id = (select auth.uid())
  );
$$;
grant execute on function public.is_group_member(uuid) to authenticated;
grant execute on function public.is_group_owner(uuid) to authenticated;

-- profiles
create policy profiles_select_own on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Simple owner-only tables: one policy per command.
do $$
declare
  t text;
begin
  foreach t in array array['subjects', 'study_tasks', 'study_sessions', 'exams', 'planner_blocks',
    'study_habits', 'habit_completions', 'study_notes', 'flashcards', 'quiz_attempts']
  loop
    execute format('create policy %1$s_select_own on public.%1$s for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('create policy %1$s_insert_own on public.%1$s for insert to authenticated with check (user_id = (select auth.uid()))', t);
    execute format('create policy %1$s_update_own on public.%1$s for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('create policy %1$s_delete_own on public.%1$s for delete to authenticated using (user_id = (select auth.uid()))', t);
  end loop;
end;
$$;

create policy xp_events_select_own on public.xp_events for select to authenticated
  using (user_id = (select auth.uid()));
create policy achievements_select_all on public.achievements for select to anon, authenticated
  using (true);
create policy user_achievements_select_own on public.user_achievements for select to authenticated
  using (user_id = (select auth.uid()));

-- groups
create policy study_groups_select on public.study_groups for select to authenticated
  using (is_public or owner_id = (select auth.uid()) or public.is_group_member(id));
create policy study_groups_insert on public.study_groups for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy study_groups_update on public.study_groups for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy study_groups_delete on public.study_groups for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy group_members_select on public.group_members for select to authenticated
  using (public.is_group_member(group_id));
-- Direct joins are only allowed for public groups; private groups use join_group_by_code().
create policy group_members_insert on public.group_members for insert to authenticated
  with check (
    user_id = (select auth.uid()) and role = 'member'
    and exists (select 1 from public.study_groups g where g.id = group_id and g.is_public)
  );
create policy group_members_delete on public.group_members for delete to authenticated
  using (
    (user_id = (select auth.uid()) and role <> 'owner')
    or (public.is_group_owner(group_id) and role <> 'owner')
  );

-- buddies
create policy study_buddies_select on public.study_buddies for select to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));
create policy study_buddies_update on public.study_buddies for update to authenticated
  using (addressee_id = (select auth.uid())) with check (addressee_id = (select auth.uid()) and status = 'accepted');
create policy study_buddies_delete on public.study_buddies for delete to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));

-- challenges: global ones are visible to everyone signed in; group ones to members.
create policy challenges_select on public.challenges for select to authenticated
  using (group_id is null or public.is_group_member(group_id));
create policy challenges_insert on public.challenges for insert to authenticated
  with check (
    created_by = (select auth.uid()) and group_id is not null and public.is_group_owner(group_id)
    and xp_reward <= 200 and ends_at <= starts_at + interval '31 days'
  );
create policy challenges_delete on public.challenges for delete to authenticated
  using (created_by = (select auth.uid()) and group_id is not null);

create policy challenge_participants_select on public.challenge_participants for select to authenticated
  using (user_id = (select auth.uid()));
create policy challenge_participants_insert on public.challenge_participants for insert to authenticated
  with check (
    user_id = (select auth.uid()) and completed_at is null
    and exists (
      select 1 from public.challenges c
      where c.id = challenge_id and c.ends_at > now()
        and (c.group_id is null or public.is_group_member(c.group_id))
    )
  );
create policy challenge_participants_delete on public.challenge_participants for delete to authenticated
  using (user_id = (select auth.uid()) and completed_at is null);

create policy notifications_select on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notifications_delete on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));

-- ===========================================================================
-- 3. Internal helpers (not executable by clients)
-- ===========================================================================
create or replace function public.user_timezone(p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.timezone from public.profiles p where p.id = p_user), 'UTC');
$$;

create or replace function public.user_today(p_user uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select (now() at time zone public.user_timezone(p_user))::date;
$$;

-- Total XP needed to reach a level is 50 * L * (L - 1): 2 → 100, 3 → 300, 5 → 1000, 10 → 4500.
create or replace function public.level_for_xp(p_xp integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select greatest(1, floor((1 + sqrt(1 + greatest(p_xp, 0) / 12.5)) / 2)::integer);
$$;
grant execute on function public.level_for_xp(integer) to anon, authenticated;

create or replace function public.streak_for(p_user uuid)
returns table (current_streak integer, longest_streak integer)
language sql
stable
security definer
set search_path = ''
as $$
  with tz as (select public.user_timezone(p_user) as name),
  days as (
    select distinct (s.started_at at time zone (select name from tz))::date as d
    from public.study_sessions s
    where s.user_id = p_user
  ),
  runs as (select d, d - (row_number() over (order by d))::integer as grp from days),
  islands as (select grp, max(d) as last_day, count(*)::integer as len from runs group by grp)
  select
    coalesce((
      select i.len from islands i
      where i.last_day >= public.user_today(p_user) - 1
      order by i.last_day desc limit 1
    ), 0),
    coalesce((select max(len) from islands), 0);
$$;

create or replace function public.stats_for(p_user uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v jsonb;
  v_streak record;
begin
  select * into v_streak from public.streak_for(p_user);
  select jsonb_build_object(
    'study_minutes', coalesce((select sum(duration_minutes) from public.study_sessions where user_id = p_user), 0),
    'session_count', (select count(*) from public.study_sessions where user_id = p_user),
    'focus_sessions', (select count(*) from public.study_sessions where user_id = p_user and kind = 'focus'),
    'tasks_completed', (select count(*) from public.study_tasks where user_id = p_user and status = 'done'),
    'streak_days', v_streak.current_streak,
    'longest_streak', v_streak.longest_streak,
    'habit_checkins', (select count(*) from public.habit_completions where user_id = p_user),
    'cards_reviewed', coalesce((select sum(review_count) from public.flashcards where user_id = p_user), 0),
    'challenges_completed', (select count(*) from public.challenge_participants where user_id = p_user and completed_at is not null),
    'groups_joined', (select count(*) from public.group_members where user_id = p_user),
    'xp', (select xp from public.profiles where id = p_user),
    'level', public.level_for_xp((select xp from public.profiles where id = p_user))
  ) into v;
  return v;
end;
$$;

create or replace function public.notify(p_user uuid, p_type text, p_title text, p_body text, p_link text, p_key text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, type, title, body, link, dedupe_key)
  values (p_user, p_type, p_title, p_body, p_link, p_key)
  on conflict (user_id, dedupe_key) do nothing;
$$;

-- Awards achievements whose threshold is met. Each achievement can be earned once.
create or replace function public.check_achievements(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stats jsonb;
  a record;
  v_round integer := 0;
  v_awarded boolean;
begin
  loop
    v_round := v_round + 1;
    v_awarded := false;
    v_stats := public.stats_for(p_user);
    for a in
      select ach.* from public.achievements ach
      where not exists (
        select 1 from public.user_achievements ua where ua.user_id = p_user and ua.achievement_id = ach.id
      )
      order by ach.sort_order
    loop
      if coalesce((v_stats ->> a.metric)::integer, 0) >= a.threshold then
        insert into public.user_achievements (user_id, achievement_id) values (p_user, a.id)
          on conflict do nothing;
        if a.xp_reward > 0 then
          insert into public.xp_events (user_id, source, amount) values (p_user, 'achievement', a.xp_reward);
          update public.profiles set xp = xp + a.xp_reward where id = p_user;
        end if;
        perform public.notify(p_user, 'achievement', 'Achievement unlocked: ' || a.name, a.description,
          '/profile', 'ach:' || a.code);
        v_awarded := true;
      end if;
    end loop;
    -- XP from achievements can unlock level achievements; one extra pass is enough.
    exit when not v_awarded or v_round >= 3;
  end loop;
end;
$$;

-- Adds (or removes) XP. Positive awards can be capped per source per day to stop farming.
create or replace function public.award_xp(p_user uuid, p_amount integer, p_source text, p_daily_cap integer default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_amount integer := p_amount;
  v_today_total integer;
begin
  if p_user is null or v_amount = 0 then
    return 0;
  end if;
  if v_amount > 0 and p_daily_cap is not null then
    select coalesce(sum(amount), 0) into v_today_total
    from public.xp_events
    where user_id = p_user and source = p_source and amount > 0
      and created_at >= date_trunc('day', now() at time zone public.user_timezone(p_user))
                        at time zone public.user_timezone(p_user);
    v_amount := least(v_amount, p_daily_cap - v_today_total);
    if v_amount <= 0 then
      return 0;
    end if;
  end if;
  insert into public.xp_events (user_id, source, amount) values (p_user, p_source, v_amount);
  update public.profiles set xp = greatest(0, xp + v_amount) where id = p_user;
  if v_amount > 0 then
    perform public.check_achievements(p_user);
  end if;
  return v_amount;
end;
$$;

-- ===========================================================================
-- 4. Triggers
-- ===========================================================================

-- New auth user → profile row.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := left(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1), '')), 60);
  v_tz text := coalesce(new.raw_user_meta_data ->> 'timezone', 'UTC');
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = v_tz) then
    v_tz := 'UTC';
  end if;
  insert into public.profiles (id, display_name, timezone) values (new.id, v_name, v_tz)
    on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.validate_profile()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'Unknown time zone: %', new.timezone using errcode = 'check_violation';
  end if;
  new.display_name := btrim(new.display_name);
  return new;
end;
$$;
create trigger profiles_validate before insert or update on public.profiles
  for each row execute function public.validate_profile();

-- Study sessions: cap at 24h per local day, then award XP (1 per minute, +5 per focus session).
create or replace function public.study_sessions_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tz text := public.user_timezone(new.user_id);
  v_day_total integer;
begin
  select coalesce(sum(duration_minutes), 0) into v_day_total
  from public.study_sessions
  where user_id = new.user_id
    and (started_at at time zone v_tz)::date = (new.started_at at time zone v_tz)::date;
  if v_day_total + new.duration_minutes > 1440 then
    raise exception 'Study time for a single day cannot exceed 24 hours' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger study_sessions_before_insert before insert on public.study_sessions
  for each row execute function public.study_sessions_before_insert();

create or replace function public.study_sessions_xp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.started_at > now() - interval '30 days' then
      perform public.award_xp(new.user_id, new.duration_minutes + case when new.kind = 'focus' then 5 else 0 end, 'study');
    else
      perform public.check_achievements(new.user_id);
    end if;
    return new;
  else
    if old.started_at > now() - interval '30 days' then
      perform public.award_xp(old.user_id, -(old.duration_minutes + case when old.kind = 'focus' then 5 else 0 end), 'study');
    end if;
    return old;
  end if;
end;
$$;
create trigger study_sessions_xp after insert or delete on public.study_sessions
  for each row execute function public.study_sessions_xp();

-- Tasks: maintain completed_at; XP on completion (capped); spawn next instance of recurring tasks.
create or replace function public.study_tasks_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'done' and (tg_op = 'INSERT' or old.status <> 'done') then
    new.completed_at := now();
  elsif new.status <> 'done' then
    new.completed_at := null;
  end if;
  return new;
end;
$$;
create trigger study_tasks_before_write before insert or update on public.study_tasks
  for each row execute function public.study_tasks_before_write();

create or replace function public.study_tasks_after_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next timestamptz;
begin
  if new.status = 'done' and old.status <> 'done' then
    perform public.award_xp(new.user_id, 10, 'task', 300);
    if new.recurrence <> 'none' and new.due_at is not null then
      v_next := new.due_at + case new.recurrence when 'daily' then interval '1 day' else interval '7 days' end;
      if not exists (
        select 1 from public.study_tasks t
        where t.user_id = new.user_id and t.title = new.title and t.due_at = v_next
      ) then
        insert into public.study_tasks (user_id, subject_id, title, description, priority, due_at, estimated_minutes, recurrence)
        values (new.user_id, new.subject_id, new.title, new.description, new.priority, v_next, new.estimated_minutes, new.recurrence);
      end if;
    end if;
  elsif old.status = 'done' and new.status <> 'done' then
    perform public.award_xp(new.user_id, -10, 'task');
  end if;
  return new;
end;
$$;
create trigger study_tasks_after_update after update of status on public.study_tasks
  for each row execute function public.study_tasks_after_update();

-- Habit check-ins: only for the last 7 days (no back-filling the whole calendar), XP capped.
create or replace function public.habit_completions_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := public.user_today(new.user_id);
begin
  if new.completed_on > v_today or new.completed_on < v_today - 7 then
    raise exception 'Habits can only be checked in for the last 7 days' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger habit_completions_before_insert before insert on public.habit_completions
  for each row execute function public.habit_completions_before_insert();

create or replace function public.habit_completions_xp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.award_xp(new.user_id, 5, 'habit', 50);
    return new;
  end if;
  perform public.award_xp(old.user_id, -5, 'habit');
  return old;
end;
$$;
create trigger habit_completions_xp after insert or delete on public.habit_completions
  for each row execute function public.habit_completions_xp();

-- Groups: the creator becomes the owner member.
create or replace function public.study_groups_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.group_members (group_id, user_id, role) values (new.id, new.owner_id, 'owner')
    on conflict do nothing;
  perform public.check_achievements(new.owner_id);
  return new;
end;
$$;
create trigger study_groups_after_insert after insert on public.study_groups
  for each row execute function public.study_groups_after_insert();

create or replace function public.group_members_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.check_achievements(new.user_id);
  return new;
end;
$$;
create trigger group_members_after_insert after insert on public.group_members
  for each row execute function public.group_members_after_insert();

-- ===========================================================================
-- 5. RPC functions callable by signed-in users
-- ===========================================================================

-- Durable, per-user fixed-window rate limiter. Returns true when the call is allowed.
create or replace function public.check_rate_limit(p_bucket text, p_max integer, p_window_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_window timestamptz;
  v_hits integer;
begin
  if v_user is null then
    return false;
  end if;
  if p_bucket !~ '^[a-z_:]{1,40}$' or p_max < 1 or p_window_seconds < 1 or p_window_seconds > 86400 then
    raise exception 'Invalid rate limit parameters' using errcode = 'invalid_parameter_value';
  end if;
  v_window := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  insert into public.rate_limits as r (user_id, bucket, window_start, hits)
  values (v_user, p_bucket, v_window, 1)
  on conflict (user_id, bucket, window_start) do update set hits = r.hits + 1
  returning hits into v_hits;
  delete from public.rate_limits where user_id = v_user and window_start < now() - interval '2 days';
  return v_hits <= p_max;
end;
$$;

create or replace function public.get_my_stats()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when auth.uid() is null then null else public.stats_for(auth.uid()) end;
$$;

-- SM-2 spaced repetition. quality: 0–5 (UI uses 1 = again, 3 = hard, 4 = good, 5 = easy).
create or replace function public.review_flashcard(p_card uuid, p_quality integer)
returns public.flashcards
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.flashcards;
  v_was_due boolean;
  v_ef numeric;
begin
  if p_quality is null or p_quality < 0 or p_quality > 5 then
    raise exception 'quality must be between 0 and 5' using errcode = 'invalid_parameter_value';
  end if;
  select * into c from public.flashcards where id = p_card and user_id = auth.uid() for update;
  if not found then
    raise exception 'Flashcard not found' using errcode = 'no_data_found';
  end if;
  v_was_due := c.due_at <= now();
  v_ef := greatest(1.3, least(3.5, c.ease_factor + (0.1 - (5 - p_quality) * (0.08 + (5 - p_quality) * 0.02))));
  if p_quality < 3 then
    c.repetitions := 0;
    c.interval_days := 0;
    c.due_at := now() + interval '10 minutes';
  else
    c.repetitions := c.repetitions + 1;
    c.interval_days := case
      when c.repetitions = 1 then 1
      when c.repetitions = 2 then 6
      else least(3650, greatest(1, round(c.interval_days * v_ef)::integer))
    end;
    c.due_at := now() + make_interval(days => c.interval_days);
  end if;
  update public.flashcards set
    ease_factor = round(v_ef, 2),
    repetitions = c.repetitions,
    interval_days = c.interval_days,
    due_at = c.due_at,
    last_reviewed_at = now(),
    review_count = review_count + 1,
    correct_count = correct_count + case when p_quality >= 3 then 1 else 0 end
  where id = c.id
  returning * into c;
  if v_was_due then
    perform public.award_xp(c.user_id, 1, 'flashcard', 150);
  end if;
  return c;
end;
$$;

create or replace function public.join_group_by_code(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group uuid;
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'Not signed in' using errcode = 'insufficient_privilege';
  end if;
  select id into v_group from public.study_groups where invite_code = lower(btrim(p_code));
  if v_group is null then
    raise exception 'Invite code not found' using errcode = 'no_data_found';
  end if;
  select count(*) into v_count from public.group_members where group_id = v_group;
  if v_count >= 50 then
    raise exception 'This group is full' using errcode = 'check_violation';
  end if;
  insert into public.group_members (group_id, user_id, role) values (v_group, auth.uid(), 'member')
    on conflict do nothing;
  return v_group;
end;
$$;

create or replace function public.week_start()
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select date_trunc('week', now() at time zone 'UTC') at time zone 'UTC';
$$;

create or replace function public.get_group_overview(p_group uuid)
returns table (user_id uuid, display_name text, username text, role text, weekly_minutes integer,
  current_streak integer, level integer, is_me boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_group_member(p_group) then
    raise exception 'Not a member of this group' using errcode = 'insufficient_privilege';
  end if;
  return query
    select m.user_id, p.display_name, p.username, m.role,
      coalesce((select sum(s.duration_minutes) from public.study_sessions s
                where s.user_id = m.user_id and s.started_at >= public.week_start()), 0)::integer,
      (select st.current_streak from public.streak_for(m.user_id) st),
      public.level_for_xp(p.xp),
      m.user_id = auth.uid()
    from public.group_members m
    join public.profiles p on p.id = m.user_id
    where m.group_id = p_group
    order by 5 desc, p.display_name;
end;
$$;

create or replace function public.send_buddy_request(p_username text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target uuid;
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not signed in' using errcode = 'insufficient_privilege';
  end if;
  select id into v_target from public.profiles where username = lower(btrim(p_username));
  if v_target is null then
    raise exception 'No student with that username' using errcode = 'no_data_found';
  end if;
  if v_target = auth.uid() then
    raise exception 'You cannot add yourself' using errcode = 'check_violation';
  end if;
  insert into public.study_buddies (requester_id, addressee_id) values (auth.uid(), v_target)
    on conflict do nothing
    returning id into v_id;
  if v_id is null then
    raise exception 'A buddy request already exists' using errcode = 'unique_violation';
  end if;
  perform public.notify(v_target, 'buddy', 'New study buddy request',
    coalesce(nullif((select display_name from public.profiles where id = auth.uid()), ''), 'A student') || ' wants to study together.',
    '/groups', 'buddy:' || v_id);
  return v_id;
end;
$$;

create or replace function public.get_buddies()
returns table (id uuid, status text, direction text, buddy_id uuid, display_name text, username text,
  weekly_minutes integer, current_streak integer)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, b.status,
    case when b.requester_id = auth.uid() then 'outgoing' else 'incoming' end,
    o.id, o.display_name, o.username,
    case when b.status = 'accepted' then coalesce((select sum(s.duration_minutes) from public.study_sessions s
      where s.user_id = o.id and s.started_at >= public.week_start()), 0)::integer end,
    case when b.status = 'accepted' then (select st.current_streak from public.streak_for(o.id) st) end
  from public.study_buddies b
  join public.profiles o on o.id = case when b.requester_id = auth.uid() then b.addressee_id else b.requester_id end
  where auth.uid() in (b.requester_id, b.addressee_id)
  order by b.status, o.display_name;
$$;

create or replace function public.get_leaderboard(p_scope text default 'week', p_limit integer default 50)
returns table (rank bigint, user_id uuid, display_name text, username text, score integer,
  level integer, current_streak integer, is_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with scored as (
    select p.id, p.display_name, p.username, p.xp,
      case when p_scope = 'all' then p.xp
        else coalesce((select sum(e.amount) from public.xp_events e
          where e.user_id = p.id and e.created_at >= public.week_start()), 0)::integer
      end as score
    from public.profiles p
    where auth.uid() is not null and (p.show_on_leaderboard or p.id = auth.uid())
  ),
  ranked as (
    select s.*, rank() over (order by s.score desc) as rnk from scored s where s.score > 0 or s.id = auth.uid()
  )
  select r.rnk, r.id, coalesce(nullif(r.display_name, ''), 'Student'), r.username, r.score,
    public.level_for_xp(r.xp), (select st.current_streak from public.streak_for(r.id) st), r.id = auth.uid()
  from ranked r
  where r.rnk <= least(greatest(p_limit, 1), 100) or r.id = auth.uid()
  order by r.rnk, r.display_name;
$$;

-- Creates this week's global challenges if they don't exist yet (idempotent).
create or replace function public.ensure_weekly_challenges()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_start timestamptz := public.week_start();
  v_end timestamptz := public.week_start() + interval '7 days';
  v_tag text := to_char(public.week_start() at time zone 'UTC', 'IYYY-IW');
begin
  insert into public.challenges (code, title, description, metric, target, xp_reward, starts_at, ends_at)
  values
    ('w' || v_tag || '-minutes', '10-Hour Week', 'Log 10 hours of study this week.', 'study_minutes', 600, 100, v_start, v_end),
    ('w' || v_tag || '-focus', 'Deep Focus', 'Complete 10 focus sessions this week.', 'focus_sessions', 10, 60, v_start, v_end),
    ('w' || v_tag || '-tasks', 'Task Crusher', 'Complete 15 study tasks this week.', 'tasks_completed', 15, 75, v_start, v_end),
    ('w' || v_tag || '-habits', 'Habit Builder', 'Make 20 habit check-ins this week.', 'habit_checkins', 20, 60, v_start, v_end),
    ('w' || v_tag || '-cards', 'Memory Master', 'Review 100 flashcards this week.', 'cards_reviewed', 100, 60, v_start, v_end)
  on conflict (code) do nothing;
end;
$$;

create or replace function public.metric_progress(p_user uuid, p_metric text, p_from timestamptz, p_to timestamptz)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case p_metric
    when 'study_minutes' then (select coalesce(sum(duration_minutes), 0) from public.study_sessions
      where user_id = p_user and started_at >= p_from and started_at < p_to)
    when 'focus_sessions' then (select count(*) from public.study_sessions
      where user_id = p_user and kind = 'focus' and started_at >= p_from and started_at < p_to)
    when 'tasks_completed' then (select count(*) from public.study_tasks
      where user_id = p_user and status = 'done' and completed_at >= p_from and completed_at < p_to)
    when 'habit_checkins' then (select count(*) from public.habit_completions
      where user_id = p_user and created_at >= p_from and created_at < p_to)
    when 'cards_reviewed' then (select count(*) from public.xp_events
      where user_id = p_user and source = 'flashcard' and created_at >= p_from and created_at < p_to)
    else 0
  end::integer;
$$;

create or replace function public.get_challenges()
returns table (id uuid, title text, description text, metric text, target integer, xp_reward integer,
  starts_at timestamptz, ends_at timestamptz, group_id uuid, group_name text, joined boolean,
  completed_at timestamptz, progress integer, participants bigint)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in' using errcode = 'insufficient_privilege';
  end if;
  perform public.ensure_weekly_challenges();
  return query
    select c.id, c.title, c.description, c.metric, c.target, c.xp_reward, c.starts_at, c.ends_at,
      c.group_id, g.name,
      cp.user_id is not null,
      cp.completed_at,
      public.metric_progress(auth.uid(), c.metric, c.starts_at, c.ends_at),
      (select count(*) from public.challenge_participants x where x.challenge_id = c.id)
    from public.challenges c
    left join public.study_groups g on g.id = c.group_id
    left join public.challenge_participants cp on cp.challenge_id = c.id and cp.user_id = auth.uid()
    where c.ends_at > now() - interval '7 days'
      and (c.group_id is null or public.is_group_member(c.group_id))
    order by (c.ends_at < now()), c.group_id nulls first, c.ends_at, c.title;
end;
$$;

create or replace function public.claim_challenge(p_challenge uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.challenges;
  v_progress integer;
begin
  select * into c from public.challenges where id = p_challenge;
  if not found or not (c.group_id is null or public.is_group_member(c.group_id)) then
    raise exception 'Challenge not found' using errcode = 'no_data_found';
  end if;
  if not exists (select 1 from public.challenge_participants
                 where challenge_id = c.id and user_id = auth.uid() and completed_at is null) then
    raise exception 'Join the challenge first, or it is already completed' using errcode = 'check_violation';
  end if;
  v_progress := public.metric_progress(auth.uid(), c.metric, c.starts_at, c.ends_at);
  if v_progress < c.target then
    raise exception 'Challenge target not reached yet' using errcode = 'check_violation';
  end if;
  update public.challenge_participants set completed_at = now()
    where challenge_id = c.id and user_id = auth.uid();
  perform public.award_xp(auth.uid(), c.xp_reward, 'challenge');
  perform public.check_achievements(auth.uid());
  return c.xp_reward;
end;
$$;

-- Creates reminder notifications (idempotent per item and day).
create or replace function public.generate_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_today date;
  v_due integer;
  v_before integer;
  v_after integer;
begin
  if v_user is null then
    return 0;
  end if;
  v_today := public.user_today(v_user);
  select count(*) into v_before from public.notifications where user_id = v_user;

  insert into public.notifications (user_id, type, title, body, link, dedupe_key)
  select v_user, 'deadline', 'Due soon: ' || left(t.title, 120),
    'This task is due ' || to_char(t.due_at at time zone public.user_timezone(v_user), 'Dy DD Mon, HH24:MI') || '.',
    '/tasks', 'task:' || t.id || ':' || to_char(t.due_at, 'YYYYMMDDHH24MI')
  from public.study_tasks t
  where t.user_id = v_user and t.status <> 'done' and t.due_at between now() and now() + interval '24 hours'
  on conflict (user_id, dedupe_key) do nothing;

  insert into public.notifications (user_id, type, title, body, link, dedupe_key)
  select v_user, 'revision', 'Revise: ' || left(n.title, 120), 'You scheduled this note for revision.',
    '/notes', 'note:' || n.id || ':' || n.review_at
  from public.study_notes n
  where n.user_id = v_user and n.review_at is not null and n.review_at <= v_today
  on conflict (user_id, dedupe_key) do nothing;

  select count(*) into v_due from public.flashcards where user_id = v_user and due_at <= now();
  if v_due > 0 then
    perform public.notify(v_user, 'flashcards', v_due || ' flashcard' || case when v_due = 1 then '' else 's' end || ' due',
      'Keep your memory fresh with a quick review.', '/flashcards', 'cards:' || v_today);
  end if;

  insert into public.notifications (user_id, type, title, body, link, dedupe_key)
  select v_user, 'system', 'Exam in ' || (e.exam_date - v_today) || ' day(s): ' || left(e.title, 100),
    'Check your exam plan in the Study Planner.', '/planner', 'exam:' || e.id || ':' || e.exam_date
  from public.exams e
  where e.user_id = v_user and e.exam_date between v_today and v_today + 7
  on conflict (user_id, dedupe_key) do nothing;

  select count(*) into v_after from public.notifications where user_id = v_user;
  return v_after - v_before;
end;
$$;

-- Public profile, only when the owner opted in. Returns null otherwise.
create or replace function public.get_public_profile(p_username text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  p public.profiles;
  v_stats jsonb;
begin
  select * into p from public.profiles where username = lower(btrim(p_username)) and is_public;
  if not found then
    return null;
  end if;
  v_stats := public.stats_for(p.id);
  return jsonb_build_object(
    'username', p.username,
    'display_name', p.display_name,
    'bio', p.bio,
    'school', p.school,
    'joined', p.created_at,
    'xp', p.xp,
    'level', public.level_for_xp(p.xp),
    'study_minutes', v_stats -> 'study_minutes',
    'current_streak', v_stats -> 'streak_days',
    'longest_streak', v_stats -> 'longest_streak',
    'tasks_completed', v_stats -> 'tasks_completed',
    'achievements', coalesce((
      select jsonb_agg(jsonb_build_object('name', a.name, 'icon', a.icon, 'description', a.description,
        'earned_at', ua.earned_at) order by ua.earned_at desc)
      from public.user_achievements ua join public.achievements a on a.id = ua.achievement_id
      where ua.user_id = p.id), '[]'::jsonb)
  );
end;
$$;

-- Permanently deletes the caller's account and all their data (cascades from auth.users).
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in' using errcode = 'insufficient_privilege';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

-- Re-assert function privileges: platform default privileges may have granted EXECUTE to anon/authenticated.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_group_member(uuid) to authenticated;
grant execute on function public.is_group_owner(uuid) to authenticated;
grant execute on function public.level_for_xp(integer) to anon, authenticated;
grant execute on function public.check_rate_limit(text, integer, integer) to authenticated;
grant execute on function public.get_my_stats() to authenticated;
grant execute on function public.review_flashcard(uuid, integer) to authenticated;
grant execute on function public.join_group_by_code(text) to authenticated;
grant execute on function public.get_group_overview(uuid) to authenticated;
grant execute on function public.send_buddy_request(text) to authenticated;
grant execute on function public.get_buddies() to authenticated;
grant execute on function public.get_leaderboard(text, integer) to authenticated;
grant execute on function public.get_challenges() to authenticated;
grant execute on function public.claim_challenge(uuid) to authenticated;
grant execute on function public.generate_reminders() to authenticated;
grant execute on function public.get_public_profile(text) to anon, authenticated;
grant execute on function public.delete_my_account() to authenticated;
