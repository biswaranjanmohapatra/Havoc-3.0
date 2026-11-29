-- Achievement catalogue (reference data, readable by everyone).
insert into public.achievements (code, name, description, icon, xp_reward, metric, threshold, sort_order) values
  ('first_session',   'First Step',        'Log your first study session.',           'footprints', 10,  'session_count',        1,    1),
  ('focus_10',        'Focused Mind',      'Complete 10 focus sessions.',             'timer',      25,  'focus_sessions',       10,   2),
  ('focus_50',        'Deep Worker',       'Complete 50 focus sessions.',             'brain',      75,  'focus_sessions',       50,   3),
  ('hours_10',        'Ten Hours In',      'Study for a total of 10 hours.',          'clock',      30,  'study_minutes',        600,  4),
  ('hours_50',        'Fifty Hours',       'Study for a total of 50 hours.',          'hourglass',  100, 'study_minutes',        3000, 5),
  ('hours_100',       'Centurion',         'Study for a total of 100 hours.',         'trophy',     200, 'study_minutes',        6000, 6),
  ('streak_3',        'Warming Up',        'Study 3 days in a row.',                  'flame',      15,  'streak_days',          3,    7),
  ('streak_7',        'On Fire',           'Study 7 days in a row.',                  'flame',      50,  'streak_days',          7,    8),
  ('streak_30',       'Unstoppable',       'Study 30 days in a row.',                 'zap',        200, 'streak_days',          30,   9),
  ('tasks_10',        'Getting Things Done','Complete 10 tasks.',                     'check-check',20,  'tasks_completed',      10,   10),
  ('tasks_50',        'Task Master',       'Complete 50 tasks.',                      'list-checks',75,  'tasks_completed',      50,   11),
  ('habits_30',       'Habit Former',      'Make 30 habit check-ins.',                'repeat',     40,  'habit_checkins',       30,   12),
  ('cards_100',       'Card Shark',        'Review 100 flashcards.',                  'layers',     40,  'cards_reviewed',       100,  13),
  ('cards_500',       'Total Recall',      'Review 500 flashcards.',                  'sparkles',   120, 'cards_reviewed',       500,  14),
  ('challenge_1',     'Challenger',        'Complete a weekly challenge.',            'swords',     25,  'challenges_completed', 1,    15),
  ('group_1',         'Better Together',   'Join or create a study group.',           'users',      15,  'groups_joined',        1,    16),
  ('level_5',         'Rising Scholar',    'Reach level 5.',                          'graduation-cap', 0, 'level',              5,    17),
  ('level_10',        'Scholar',           'Reach level 10.',                         'crown',      0,   'level',                10,   18)
on conflict (code) do update set
  name = excluded.name, description = excluded.description, icon = excluded.icon,
  xp_reward = excluded.xp_reward, metric = excluded.metric, threshold = excluded.threshold,
  sort_order = excluded.sort_order;
