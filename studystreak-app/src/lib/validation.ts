import { z } from 'zod';

/** Shared, strict input schemas. Every API write is parsed with one of these before touching the DB. */

const text = (max: number) => z.string().trim().max(max);
const requiredText = (max: number) => z.string().trim().min(1, 'Required').max(max);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Must be a hex colour like #f97316');
const optionalId = z.uuid().nullable().optional();
const isoDateTime = z.iso.datetime({ offset: true });
const isoDate = z.iso.date();

export const idParam = z.uuid();

export const priority = z.enum(['low', 'medium', 'high', 'urgent']);
export const taskStatus = z.enum(['todo', 'in_progress', 'done']);

export const subjectCreate = z.object({ name: requiredText(60), color: color.optional() }).strict();
export const subjectUpdate = subjectCreate.partial().strict();

export const taskCreate = z
  .object({
    title: requiredText(200),
    description: text(5000).optional(),
    subject_id: optionalId,
    priority: priority.optional(),
    status: taskStatus.optional(),
    due_at: isoDateTime.nullable().optional(),
    estimated_minutes: z.number().int().min(5).max(1440).nullable().optional(),
    recurrence: z.enum(['none', 'daily', 'weekly']).optional(),
  })
  .strict();
export const taskUpdate = taskCreate.partial().strict();

export const sessionCreate = z
  .object({
    duration_minutes: z.number().int().min(1).max(240),
    started_at: isoDateTime,
    kind: z.enum(['focus', 'manual']).optional(),
    subject_id: optionalId,
    task_id: optionalId,
    notes: text(1000).optional(),
  })
  .strict()
  .refine((s) => Date.parse(s.started_at) <= Date.now() + 5 * 60_000, { message: 'Sessions cannot start in the future', path: ['started_at'] });

export const plannerCreate = z
  .object({
    title: requiredText(120),
    kind: z.enum(['study', 'revision', 'practice', 'break']).optional(),
    starts_at: isoDateTime,
    duration_minutes: z.number().int().min(5).max(600),
    recurrence: z.enum(['none', 'daily', 'weekdays', 'weekly']).optional(),
    subject_id: optionalId,
    task_id: optionalId,
    exam_id: optionalId,
  })
  .strict();
export const plannerUpdate = plannerCreate
  .partial()
  .extend({ completed_dates: z.array(isoDate).max(400).optional() })
  .strict();

export const examCreate = z
  .object({
    title: requiredText(120),
    exam_date: isoDate,
    subject_id: optionalId,
    topics: z.array(requiredText(120)).max(50).optional(),
  })
  .strict();
export const examUpdate = examCreate.partial().strict();

export const habitCreate = z
  .object({
    name: requiredText(80),
    icon: z.string().regex(/^[a-z-]{1,30}$/).optional(),
    color: color.optional(),
    target_days_per_week: z.number().int().min(1).max(7).optional(),
  })
  .strict();
export const habitUpdate = habitCreate.partial().extend({ archived: z.boolean().optional() }).strict();
export const habitToggle = z.object({ date: isoDate }).strict();

const safeUrl = z
  .url({ protocol: /^https?$/, message: 'Must be an http(s) link' })
  .max(2000);
export const resourceLink = z.object({ label: requiredText(100), url: safeUrl }).strict();

export const noteCreate = z
  .object({
    title: requiredText(160),
    content: z.string().max(100_000).optional(),
    subject_id: optionalId,
    resources: z.array(resourceLink).max(30).optional(),
    review_at: isoDate.nullable().optional(),
    pinned: z.boolean().optional(),
  })
  .strict();
export const noteUpdate = noteCreate.partial().strict();

export const flashcardCreate = z
  .object({
    front: requiredText(1000),
    back: requiredText(2000),
    deck: requiredText(60).optional(),
    subject_id: optionalId,
    note_id: optionalId,
  })
  .strict();
export const flashcardUpdate = flashcardCreate.partial().strict();
export const flashcardBulk = z.object({ cards: z.array(flashcardCreate).min(1).max(100) }).strict();
export const flashcardReview = z.object({ quality: z.number().int().min(0).max(5) }).strict();

export const quizAttemptCreate = z
  .object({
    total: z.number().int().min(1).max(100),
    correct: z.number().int().min(0).max(100),
    deck: text(60).nullable().optional(),
    subject_id: optionalId,
  })
  .strict()
  .refine((q) => q.correct <= q.total, { message: 'correct cannot exceed total', path: ['correct'] });

export const groupCreate = z
  .object({
    name: z.string().trim().min(2).max(60),
    description: text(500).optional(),
    is_public: z.boolean().optional(),
    weekly_goal_minutes: z.number().int().min(30).max(10000).optional(),
  })
  .strict();
export const groupUpdate = groupCreate.partial().strict();
export const groupJoin = z.object({ code: z.string().trim().toLowerCase().regex(/^[a-z0-9]{8,16}$/, 'Invalid invite code') }).strict();

export const groupChallengeCreate = z
  .object({
    group_id: z.uuid(),
    title: z.string().trim().min(2).max(100),
    description: text(500).optional(),
    metric: z.enum(['study_minutes', 'tasks_completed', 'habit_checkins', 'cards_reviewed', 'focus_sessions']),
    target: z.number().int().min(1).max(100000),
    xp_reward: z.number().int().min(0).max(200).optional(),
    starts_at: isoDateTime,
    ends_at: isoDateTime,
  })
  .strict()
  .refine((c) => Date.parse(c.ends_at) > Date.parse(c.starts_at), { message: 'End must be after start', path: ['ends_at'] })
  .refine((c) => Date.parse(c.ends_at) - Date.parse(c.starts_at) <= 31 * 86_400_000, { message: 'Challenges can last at most 31 days', path: ['ends_at'] });

export const buddyRequest = z.object({ username: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,24}$/, 'Invalid username') }).strict();

export const notificationUpdate = z.object({ read: z.boolean() }).strict();

export const profileUpdate = z
  .object({
    username: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,24}$/, '3–24 lowercase letters, numbers or _').nullable().optional(),
    display_name: text(60).optional(),
    bio: text(280).optional(),
    school: text(100).optional(),
    timezone: z.string().max(64).optional(),
    daily_goal_minutes: z.number().int().min(10).max(960).optional(),
    focus_minutes: z.number().int().min(5).max(120).optional(),
    short_break_minutes: z.number().int().min(1).max(30).optional(),
    long_break_minutes: z.number().int().min(5).max(60).optional(),
    daily_focus_target: z.number().int().min(1).max(20).optional(),
    is_public: z.boolean().optional(),
    show_on_leaderboard: z.boolean().optional(),
    theme: z.enum(['light', 'dark', 'system']).optional(),
  })
  .strict();

export const accountDelete = z.object({ confirm: z.literal('DELETE') }).strict();

export const autoSchedule = z
  .object({
    minutes_per_weekday: z.array(z.number().int().min(0).max(960)).length(7),
    start_minute: z.number().int().min(0).max(1380),
    max_block_minutes: z.number().int().min(15).max(180),
    break_minutes: z.number().int().min(0).max(60),
    horizon_days: z.number().int().min(1).max(28),
  })
  .strict();

export const examPlanRequest = z
  .object({
    exam_id: z.uuid(),
    daily_minutes: z.number().int().min(15).max(600),
    start_minute: z.number().int().min(0).max(1380),
  })
  .strict();

export const aiRequest = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('timetable'),
    subjects: z.array(z.object({ name: requiredText(60), weight: z.number().int().min(1).max(5) })).min(1).max(15),
    minutes_per_weekday: z.array(z.number().int().min(0).max(960)).length(7),
    goals: text(1000).optional(),
  }),
  z.object({
    action: z.literal('study_plan'),
    goal: requiredText(500),
    exam_date: isoDate.optional(),
    topics: z.array(requiredText(120)).min(1).max(30),
    daily_minutes: z.number().int().min(15).max(600),
  }),
  z.object({ action: z.literal('breakdown'), topic: requiredText(1000), total_minutes: z.number().int().min(15).max(2400) }),
  z.object({ action: z.literal('questions'), text: requiredText(30_000), count: z.number().int().min(1).max(20) }),
  z.object({ action: z.literal('summarize'), text: requiredText(60_000) }),
  z.object({ action: z.literal('revision'), topics: z.array(requiredText(120)).min(1).max(30), start_date: isoDate }),
]);
export type AiRequest = z.infer<typeof aiRequest>;

export const plannerBulk = z.object({ blocks: z.array(plannerCreate).min(1).max(200) }).strict();
export const taskBulk = z.object({ tasks: z.array(taskCreate).min(1).max(50) }).strict();
