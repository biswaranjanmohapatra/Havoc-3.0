-- Database tests: run with `npm run test:db` (needs the local stack). Everything runs in a
-- transaction that is rolled back. Any failed assertion raises and aborts with a non-zero exit.
\set ON_ERROR_STOP 1
begin;

create or replace function pg_temp.assert(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'ASSERTION FAILED: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;

create or replace function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', uid::text, true);
end $$;
grant execute on all functions in schema pg_temp to authenticated, anon;

-- Two users. Inserting into auth.users must create profiles through the trigger.
insert into auth.users (id, email, raw_user_meta_data, aud, role)
values
  ('00000000-0000-0000-0000-00000000000a', 'alice@example.test', '{"display_name":"Alice","timezone":"Asia/Kolkata"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'bob@example.test', '{"timezone":"Not/AZone"}', 'authenticated', 'authenticated');

select pg_temp.assert((select count(*) from public.profiles where id in
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b')) = 2, 'profiles created on sign-up');
select pg_temp.assert((select timezone from public.profiles where id = '00000000-0000-0000-0000-00000000000a') = 'Asia/Kolkata', 'valid timezone kept');
select pg_temp.assert((select timezone from public.profiles where id = '00000000-0000-0000-0000-00000000000b') = 'UTC', 'invalid timezone falls back to UTC');
select pg_temp.assert((select display_name from public.profiles where id = '00000000-0000-0000-0000-00000000000b') = 'bob', 'display name defaults to email local part');

-- ---------------------------------------------------------------- Alice's data
select pg_temp.login('00000000-0000-0000-0000-00000000000a');
set local role authenticated;

insert into public.subjects (id, user_id, name) values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'Physics');
insert into public.study_tasks (id, user_id, subject_id, title, due_at, recurrence)
values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001',
  'Revise optics', now() + interval '2 hours', 'weekly');
insert into public.study_sessions (user_id, subject_id, duration_minutes, started_at, kind)
values ('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 50, now() - interval '1 hour', 'focus');

select pg_temp.assert((select xp from public.profiles) = 55 + 10, 'session XP (50 min + 5 focus bonus) plus First Step achievement (10)');
select pg_temp.assert(exists (select 1 from public.user_achievements ua join public.achievements a on a.id = ua.achievement_id where a.code = 'first_session'), 'first_session achievement earned');
select pg_temp.assert((public.get_my_stats() ->> 'streak_days')::int = 1, 'streak is 1 after studying today');

-- Completing a recurring task awards XP and creates next week's instance.
update public.study_tasks set status = 'done' where id = '20000000-0000-0000-0000-000000000001';
select pg_temp.assert((select completed_at is not null from public.study_tasks where id = '20000000-0000-0000-0000-000000000001'), 'completed_at set');
select pg_temp.assert((select xp from public.profiles) = 75, 'task completion +10 XP');
select pg_temp.assert((select count(*) from public.study_tasks where title = 'Revise optics') = 2, 'recurring task spawned next instance');
update public.study_tasks set status = 'todo' where id = '20000000-0000-0000-0000-000000000001';
select pg_temp.assert((select xp from public.profiles) = 65, 'un-completing removes the task XP');
select pg_temp.assert((select completed_at is null from public.study_tasks where id = '20000000-0000-0000-0000-000000000001'), 'completed_at cleared');

-- Client cannot write XP.
do $$ begin
  update public.profiles set xp = 999999;
  raise exception 'xp update should have failed';
exception when insufficient_privilege then raise notice 'ok - profiles.xp is not writable';
end $$;

-- Profile preferences are writable, with validation.
update public.profiles set display_name = '  Alice R  ', daily_goal_minutes = 90, show_on_leaderboard = false;
select pg_temp.assert((select display_name from public.profiles) = 'Alice R', 'display name trimmed');
do $$ begin
  update public.profiles set timezone = 'Mars/Olympus';
  raise exception 'invalid timezone accepted';
exception when check_violation then raise notice 'ok - invalid timezone rejected';
end $$;

-- 24h/day cap on logged study time.
do $$ begin
  insert into public.study_sessions (user_id, duration_minutes, started_at, kind)
  select '00000000-0000-0000-0000-00000000000a', 240, now() - interval '10 minutes', 'manual' from generate_series(1, 6);
  raise exception 'daily cap not enforced';
exception when check_violation then raise notice 'ok - daily 24h cap enforced';
end $$;

-- Habits: future/backfilled check-ins rejected; XP awarded and capped.
insert into public.study_habits (id, user_id, name) values ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'Read 20 pages');
insert into public.habit_completions (habit_id, user_id, completed_on) values ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', (now() at time zone 'Asia/Kolkata')::date);
select pg_temp.assert((select xp from public.profiles) = 70, 'habit check-in +5 XP');
do $$ begin
  insert into public.habit_completions (habit_id, user_id, completed_on) values ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', current_date + 3);
  raise exception 'future check-in accepted';
exception when check_violation then raise notice 'ok - future habit check-in rejected';
end $$;

-- Flashcards: SM-2 through the RPC; SRS columns not directly writable.
insert into public.flashcards (user_id, front, back) values ('00000000-0000-0000-0000-00000000000a', 'c = ?', 'speed of light') returning id as card_id \gset
select pg_temp.assert((select interval_days from public.review_flashcard(:'card_id', 4)) = 1, 'SM-2 first good review → 1 day');
select pg_temp.assert((select xp from public.profiles) = 71, 'reviewing a due card +1 XP');
select pg_temp.assert((select interval_days from public.review_flashcard(:'card_id', 4)) = 6, 'SM-2 second good review → 6 days');
select pg_temp.assert((select xp from public.profiles) = 71, 'reviewing a card that is not due gives no XP');
select pg_temp.assert((select interval_days from public.review_flashcard(:'card_id', 5)) = 16, 'SM-2 third (easy) review → round(6 × 2.6) = 16 days');
select pg_temp.assert((select repetitions from public.review_flashcard(:'card_id', 1)) = 0, 'SM-2 lapse resets repetitions');
select pg_temp.assert((select review_count from public.flashcards where id = :'card_id') = 4, 'review_count tracked');
do $$ begin
  update public.flashcards set review_count = 1000;
  raise exception 'review_count writable';
exception when insufficient_privilege then raise notice 'ok - flashcard stats are not writable';
end $$;

-- Rate limiter.
select pg_temp.assert(public.check_rate_limit('test', 2, 60) and public.check_rate_limit('test', 2, 60) and not public.check_rate_limit('test', 2, 60), 'rate limit allows 2 then blocks');

-- Private group.
insert into public.study_groups (id, owner_id, name, invite_code) values ('50000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'Physics Squad', 'abcdef123456');
select pg_temp.assert((select role from public.group_members where group_id = '50000000-0000-0000-0000-000000000001') = 'owner', 'creator is owner member');
update public.profiles set username = 'alice';

-- ---------------------------------------------------------------- Bob
reset role;
select pg_temp.login('00000000-0000-0000-0000-00000000000b');
set local role authenticated;

select pg_temp.assert((select count(*) from public.study_tasks) = 0, 'Bob cannot see Alice''s tasks');
select pg_temp.assert((select count(*) from public.subjects) = 0, 'Bob cannot see Alice''s subjects');
select pg_temp.assert((select count(*) from public.study_sessions) = 0, 'Bob cannot see Alice''s sessions');
select pg_temp.assert((select count(*) from public.flashcards) = 0, 'Bob cannot see Alice''s flashcards');
select pg_temp.assert((select count(*) from public.profiles) = 1, 'Bob sees only his own profile');
select pg_temp.assert((select count(*) from public.study_groups) = 0, 'Bob cannot see Alice''s private group');

update public.study_tasks set title = 'hacked' where id = '20000000-0000-0000-0000-000000000001';
delete from public.study_tasks where id = '20000000-0000-0000-0000-000000000001';

do $$ begin
  insert into public.study_tasks (user_id, title) values ('00000000-0000-0000-0000-00000000000a', 'spoofed owner');
  raise exception 'spoofed insert accepted';
exception when insufficient_privilege then raise notice 'ok - cannot insert rows for another user';
end $$;
do $$ begin
  insert into public.study_tasks (user_id, subject_id, title) values ('00000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-000000000001', 'steal subject');
  raise exception 'cross-user subject reference accepted';
exception when foreign_key_violation then raise notice 'ok - cannot reference another user''s subject';
end $$;
do $$ begin
  insert into public.group_members (group_id, user_id) values ('50000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b');
  raise exception 'joined private group without code';
exception when insufficient_privilege then raise notice 'ok - cannot join private group directly';
end $$;

select pg_temp.assert(public.join_group_by_code('ABCDEF123456 ') = '50000000-0000-0000-0000-000000000001', 'join private group with invite code');
select pg_temp.assert((select count(*) from public.get_group_overview('50000000-0000-0000-0000-000000000001')) = 2, 'members see the group overview');
select pg_temp.assert((select weekly_minutes from public.get_group_overview('50000000-0000-0000-0000-000000000001') where display_name = 'Alice R') = 50, 'overview shows weekly minutes');
delete from public.group_members where group_id = '50000000-0000-0000-0000-000000000001' and role = 'owner';
select pg_temp.assert((select count(*) from public.group_members where group_id = '50000000-0000-0000-0000-000000000001') = 2, 'member cannot remove the owner');

-- Leaderboard respects show_on_leaderboard.
select pg_temp.assert(not exists (select 1 from public.get_leaderboard('all', 50) where display_name = 'Alice R'), 'hidden user not on leaderboard');
select pg_temp.assert(exists (select 1 from public.get_leaderboard('all', 50) where is_me), 'caller always sees own row');

-- Public profile only when opted in.
select pg_temp.assert(public.get_public_profile('alice') is null, 'private profile not exposed');

-- Buddy request by username, accepted by addressee only.
select pg_temp.assert(public.send_buddy_request('alice') is not null, 'buddy request sent');
update public.study_buddies set status = 'accepted';
select pg_temp.assert((select status from public.study_buddies) = 'pending', 'requester cannot accept own request');

-- Challenges.
select pg_temp.assert((select count(*) from public.get_challenges() where group_id is null) = 5, 'weekly challenges generated');

reset role;
select pg_temp.login('00000000-0000-0000-0000-00000000000a');
set local role authenticated;
select pg_temp.assert((select count(*) from public.study_tasks where title = 'hacked') = 0, 'Bob''s update had no effect');
select pg_temp.assert((select count(*) from public.study_tasks) = 2, 'Bob''s delete had no effect');
update public.study_buddies set status = 'accepted';
select pg_temp.assert((select status from public.study_buddies) = 'accepted', 'addressee can accept');
select pg_temp.assert((select current_streak from public.get_buddies()) = 0, 'buddy stats visible after accepting');
insert into public.challenge_participants (challenge_id, user_id)
  select id, '00000000-0000-0000-0000-00000000000a' from public.challenges where code like '%-minutes';
do $$ begin
  perform public.claim_challenge((select id from public.challenges where code like '%-minutes'));
  raise exception 'claimed unfinished challenge';
exception when check_violation then raise notice 'ok - cannot claim an unfinished challenge';
end $$;
select pg_temp.assert(public.generate_reminders() >= 1, 'reminders generated for task due soon');
select pg_temp.assert(public.generate_reminders() = 0, 'reminders are de-duplicated');
update public.profiles set is_public = true;
reset role;

-- ---------------------------------------------------------------- anon
set local role anon;
do $$ begin
  perform count(*) from public.study_tasks;
  raise exception 'anon read tasks';
exception when insufficient_privilege then raise notice 'ok - anon cannot read tasks';
end $$;
do $$ begin
  perform public.get_leaderboard('all', 10);
  raise exception 'anon called leaderboard';
exception when insufficient_privilege then raise notice 'ok - anon cannot call leaderboard';
end $$;
select pg_temp.assert((public.get_public_profile('alice') ->> 'display_name') = 'Alice R', 'public profile visible once opted in');
select pg_temp.assert((select count(*) from public.achievements) >= 10, 'anon can read achievement catalogue');
reset role;

-- ---------------------------------------------------------------- account deletion
select pg_temp.login('00000000-0000-0000-0000-00000000000b');
set local role authenticated;
select public.delete_my_account();
reset role;
select pg_temp.assert(not exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-00000000000b'), 'account deletion removes profile');
select pg_temp.assert(not exists (select 1 from public.group_members where user_id = '00000000-0000-0000-0000-00000000000b'), 'account deletion cascades to memberships');

rollback;
\echo 'All database tests passed.'
