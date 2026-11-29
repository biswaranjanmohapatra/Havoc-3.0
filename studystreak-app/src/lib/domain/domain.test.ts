import { describe, expect, it } from 'vitest';
import { addDays, dayKey, diffDays, formatMinutes, isValidTimeZone, startOfWeekKey, weekdayIndex } from './dates';
import { levelForXp, levelProgress, xpForLevel } from './levels';
import { computeStreak } from './streak';
import { describeInterval, nextEase, review } from './srs';
import { scheduleTasks, type Availability } from './scheduler';
import { breakDownTopic, buildExamPlan, buildWeeklyTimetable, generateQuestions, revisionDates, summarize } from './studytools';
import { completionRate, dailySeries, hourOfDayProfile, monthlySeries, subjectBreakdown, weeklySeries } from './analytics';
import { csvCell, toCsv } from './csv';

describe('dates', () => {
  it('computes day keys in a time zone', () => {
    const d = new Date('2026-11-29T20:30:00Z');
    expect(dayKey(d, 'UTC')).toBe('2026-11-29');
    expect(dayKey(d, 'Asia/Kolkata')).toBe('2026-11-30');
    expect(dayKey(d, 'America/Los_Angeles')).toBe('2026-11-29');
  });
  it('does day arithmetic across month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29');
    expect(diffDays('2027-01-02', '2026-12-30')).toBe(3);
  });
  it('finds Monday-based weeks', () => {
    expect(weekdayIndex('2026-11-30')).toBe(0); // Monday
    expect(weekdayIndex('2026-11-29')).toBe(6); // Sunday
    expect(startOfWeekKey('2026-11-29')).toBe('2026-11-23');
  });
  it('validates time zones and formats minutes', () => {
    expect(isValidTimeZone('Europe/London')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
    expect(formatMinutes(45)).toBe('45m');
    expect(formatMinutes(120)).toBe('2h');
    expect(formatMinutes(135)).toBe('2h 15m');
  });
});

describe('levels (mirror of public.level_for_xp)', () => {
  it.each([
    [0, 1], [99, 1], [100, 2], [299, 2], [300, 3], [1000, 5], [4500, 10],
  ])('xp %i → level %i', (xp, level) => {
    expect(levelForXp(xp)).toBe(level);
  });
  it('reports progress inside a level', () => {
    expect(xpForLevel(3)).toBe(300);
    expect(levelProgress(400)).toEqual({ level: 3, current: 100, needed: 300, ratio: 1 / 3 });
  });
});

describe('streaks', () => {
  it('counts consecutive days ending today or yesterday', () => {
    const today = '2026-11-29';
    expect(computeStreak([], today)).toEqual({ current: 0, longest: 0 });
    expect(computeStreak(['2026-11-27', '2026-11-28', '2026-11-29'], today).current).toBe(3);
    expect(computeStreak(['2026-11-27', '2026-11-28'], today).current).toBe(2); // today not studied yet
    expect(computeStreak(['2026-11-26', '2026-11-27'], today).current).toBe(0); // missed yesterday
  });
  it('finds the longest run', () => {
    expect(computeStreak(['2026-01-01', '2026-01-02', '2026-01-03', '2026-02-01'], '2026-11-29')).toEqual({ current: 0, longest: 3 });
  });
});

describe('SM-2 (same vectors as the database test)', () => {
  it('follows 1 → 6 → round(6 × EF) intervals', () => {
    let s = { easeFactor: 2.5, intervalDays: 0, repetitions: 0 };
    s = review(s, 4);
    expect(s.intervalDays).toBe(1);
    s = review(s, 4);
    expect(s.intervalDays).toBe(6);
    s = review(s, 5);
    expect(s.easeFactor).toBe(2.6);
    expect(s.intervalDays).toBe(16);
    const lapse = review(s, 1);
    expect(lapse).toMatchObject({ repetitions: 0, intervalDays: 0, dueInMinutes: 10 });
  });
  it('clamps ease factor', () => {
    expect(nextEase(1.3, 0)).toBe(1.3);
    expect(nextEase(3.5, 5)).toBe(3.5);
  });
  it('rejects bad grades and formats intervals', () => {
    expect(() => review({ easeFactor: 2.5, intervalDays: 0, repetitions: 0 }, 7)).toThrow(RangeError);
    expect(describeInterval(10)).toBe('10m');
    expect(describeInterval(1440 * 6)).toBe('6d');
    expect(describeInterval(1440 * 90)).toBe('3mo');
  });
});

describe('smart scheduler', () => {
  const avail: Availability = { minutesPerWeekday: [120, 120, 120, 120, 120, 60, 0], startMinute: 17 * 60, maxBlockMinutes: 50, breakMinutes: 10 };
  const today = '2026-11-30'; // Monday

  it('puts earlier deadlines first and splits long tasks into blocks', () => {
    const { blocks, unscheduled } = scheduleTasks(
      [
        { id: 'b', title: 'Essay', priority: 'medium', dueDay: '2026-12-04', estimatedMinutes: 100 },
        { id: 'a', title: 'Lab report', priority: 'low', dueDay: '2026-11-30', estimatedMinutes: 40 },
      ],
      avail,
      today,
    );
    expect(unscheduled).toEqual([]);
    expect(blocks[0]).toMatchObject({ taskId: 'a', day: today, startMinute: 1020, durationMinutes: 40 });
    expect(blocks.filter((b) => b.taskId === 'b').every((b) => b.durationMinutes <= 50)).toBe(true);
    expect(blocks.filter((b) => b.taskId === 'b').reduce((s, b) => s + b.durationMinutes, 0)).toBe(100);
    // Second block on Monday starts after the first block plus a 10 minute break.
    expect(blocks[1]).toMatchObject({ day: today, startMinute: 1020 + 40 + 10 });
  });

  it('reports work that cannot fit before its deadline', () => {
    const { unscheduled } = scheduleTasks([{ id: 'x', title: 'Huge', priority: 'urgent', dueDay: today, estimatedMinutes: 500 }], avail, today);
    expect(unscheduled[0]).toMatchObject({ taskId: 'x', reason: 'Not enough free time before the deadline' });
    expect(unscheduled[0]!.remainingMinutes).toBeGreaterThan(0);
  });

  it('skips overdue tasks and respects booked time and zero-capacity days', () => {
    const r = scheduleTasks(
      [
        { id: 'old', title: 'Old', priority: 'high', dueDay: '2026-11-01', estimatedMinutes: 30 },
        { id: 'n', title: 'No deadline', priority: 'low', dueDay: null, estimatedMinutes: 30 },
      ],
      { ...avail, minutesPerWeekday: [0, 60, 0, 0, 0, 0, 0], booked: { '2026-12-01': 30 } },
      today,
    );
    expect(r.unscheduled[0]).toMatchObject({ taskId: 'old', reason: 'Deadline has passed' });
    expect(r.blocks).toEqual([expect.objectContaining({ taskId: 'n', day: '2026-12-01', startMinute: 1050, durationMinutes: 30 })]);
  });
});

describe('study tools', () => {
  it('builds spaced revision dates', () => {
    expect(revisionDates('2026-12-01', '2026-12-10')).toEqual(['2026-12-02', '2026-12-04', '2026-12-08']);
  });

  it('builds an exam plan that learns every topic, revises it and ends with a practice exam', () => {
    const plan = buildExamPlan({ topics: ['Kinematics', 'Forces', 'Energy', 'Waves'], examDay: '2026-12-15', today: '2026-12-01', dailyMinutes: 90 });
    for (const t of ['Kinematics', 'Forces', 'Energy', 'Waves']) {
      expect(plan.some((p) => p.topic === t && p.kind === 'study')).toBe(true);
      expect(plan.filter((p) => p.topic === t && p.kind === 'revision').length).toBeGreaterThanOrEqual(2);
    }
    expect(plan.at(-1)).toMatchObject({ kind: 'practice', day: '2026-12-14' });
    expect(plan.every((p) => p.day >= '2026-12-01' && p.day < '2026-12-15')).toBe(true);
    expect(buildExamPlan({ topics: ['x'], examDay: '2026-12-01', today: '2026-12-01', dailyMinutes: 60 })).toEqual([]);
  });

  it('shares a weekly timetable by weight', () => {
    const week = buildWeeklyTimetable({ subjects: [{ name: 'Maths', weight: 2 }, { name: 'History', weight: 1 }], minutesPerWeekday: [90, 90, 90, 0, 0, 0, 0], blockMinutes: 30 });
    const total = (name: string) => week.flat().filter((b) => b.subject === name).reduce((s, b) => s + b.minutes, 0);
    expect(total('Maths')).toBe(180);
    expect(total('History')).toBe(90);
    expect(week[3]).toEqual([]);
  });

  it('breaks topics into tasks', () => {
    const tasks = breakDownTopic('Photosynthesis, Respiration', 200);
    expect(tasks).toHaveLength(10);
    expect(tasks[0]!.title).toBe('Skim an overview of Photosynthesis');
    expect(breakDownTopic('   ')).toEqual([]);
  });

  const notes =
    'Photosynthesis is the process by which plants convert light energy into chemical energy. ' +
    'Chlorophyll absorbs light mostly in the blue and red wavelengths. ' +
    'The light reactions of photosynthesis happen in the thylakoid membranes. ' +
    'The Calvin cycle uses ATP and NADPH from the light reactions to fix carbon dioxide. ' +
    'Glucose produced by photosynthesis is used for energy and growth.';

  it('summarizes text extractively, keeping order', () => {
    const { summary, keyTerms } = summarize(notes, 2);
    expect(summary).toHaveLength(2);
    expect(notes.indexOf(summary[0]!)).toBeLessThan(notes.indexOf(summary[1]!));
    expect(keyTerms).toContain('photosynthesis');
    expect(summarize('').summary).toEqual([]);
  });

  it('generates definition, cloze and explain questions', () => {
    const qs = generateQuestions(notes, 6);
    expect(qs[0]).toEqual({ type: 'definition', question: 'What is Photosynthesis?', answer: 'the process by which plants convert light energy into chemical energy' });
    expect(qs.some((q) => q.type === 'cloze' && q.question.includes('_____'))).toBe(true);
    expect(qs.length).toBeLessThanOrEqual(6);
  });
});

describe('analytics', () => {
  const sessions = [
    { started_at: '2026-11-29T18:00:00Z', duration_minutes: 30, subject_id: 's1', kind: 'focus' as const },
    { started_at: '2026-11-28T09:00:00Z', duration_minutes: 45, subject_id: null, kind: 'manual' as const },
    { started_at: '2026-10-02T09:00:00Z', duration_minutes: 60, subject_id: 's1', kind: 'focus' as const },
  ];
  it('builds daily, weekly and monthly series', () => {
    const daily = dailySeries(sessions, 'UTC', '2026-11-29', 7);
    expect(daily).toHaveLength(7);
    expect(daily.at(-1)).toMatchObject({ key: '2026-11-29', minutes: 30 });
    expect(daily.at(-2)).toMatchObject({ key: '2026-11-28', minutes: 45 });
    expect(weeklySeries(sessions, 'UTC', '2026-11-29', 2).at(-1)).toMatchObject({ key: '2026-11-23', minutes: 75 });
    const monthly = monthlySeries(sessions, 'UTC', '2026-11-29', 3);
    expect(monthly.map((m) => m.key)).toEqual(['2026-09', '2026-10', '2026-11']);
    expect(monthly.map((m) => m.minutes)).toEqual([0, 60, 75]);
  });
  it('breaks down by subject and hour', () => {
    expect(subjectBreakdown(sessions, [{ id: 's1', name: 'Maths', color: '#ff0000' }])).toEqual([
      { id: 's1', name: 'Maths', color: '#ff0000', minutes: 90 },
      { id: 'none', name: 'No subject', color: '#94a3b8', minutes: 45 },
    ]);
    expect(hourOfDayProfile(sessions, 'UTC')[9]!.minutes).toBe(105);
  });
  it('computes task completion rate', () => {
    const r = completionRate([{ status: 'done', due_at: null }, { status: 'todo', due_at: '2020-01-01T00:00:00Z' }, { status: 'todo', due_at: null }]);
    expect(r).toEqual({ total: 3, done: 1, overdue: 1, rate: 1 / 3 });
  });
});

describe('csv', () => {
  it('escapes quotes, commas and newlines', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(toCsv(['x', 'y'], [[1, null]])).toBe('x,y\r\n1,\r\n');
  });
  it('neutralises spreadsheet formulas', () => {
    expect(csvCell('=HYPERLINK("http://evil")')).toBe('"\'=HYPERLINK(""http://evil"")"');
    expect(csvCell('+1')).toBe("'+1");
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
  });
});

import { expandBlocks, minuteOfDayIn } from './planner';
describe('planner recurrence', () => {
  const base = { id: 'b', title: 'Maths', kind: 'study' as const, duration_minutes: 60, completed_dates: ['2026-12-02'], subject_id: null, task_id: null, exam_id: null };
  it('expands one-off, daily, weekday and weekly blocks', () => {
    const start = '2026-11-30'; // Monday
    const occ = (recurrence: 'none' | 'daily' | 'weekdays' | 'weekly') =>
      expandBlocks([{ ...base, recurrence, starts_at: '2026-12-01T17:00:00Z' }], start, 14, 'UTC').map((o) => o.day);
    expect(occ('none')).toEqual(['2026-12-01']);
    expect(occ('daily')).toHaveLength(13);
    expect(occ('weekdays')).toEqual(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11']);
    expect(occ('weekly')).toEqual(['2026-12-01', '2026-12-08']);
  });
  it('tracks completion per occurrence and local start time', () => {
    const o = expandBlocks([{ ...base, recurrence: 'daily', starts_at: '2026-12-01T17:00:00Z' }], '2026-12-01', 2, 'Asia/Kolkata');
    expect(o.map((x) => [x.day, x.completed])).toEqual([['2026-12-01', false], ['2026-12-02', true]]);
    expect(minuteOfDayIn('2026-12-01T17:00:00Z', 'Asia/Kolkata')).toBe(22 * 60 + 30);
  });
});

import { tzOffsetMinutes, zonedToIso } from './dates';
describe('time zone conversion', () => {
  it('computes offsets including DST', () => {
    expect(tzOffsetMinutes(new Date('2026-12-01T00:00:00Z'), 'Asia/Kolkata')).toBe(330);
    expect(tzOffsetMinutes(new Date('2026-07-01T12:00:00Z'), 'America/New_York')).toBe(-240);
    expect(tzOffsetMinutes(new Date('2026-12-01T12:00:00Z'), 'America/New_York')).toBe(-300);
  });
  it('converts zoned wall-clock to UTC', () => {
    expect(zonedToIso('2026-12-01', 18 * 60, 'Asia/Kolkata')).toBe('2026-12-01T12:30:00.000Z');
    expect(zonedToIso('2026-07-01', 9 * 60, 'America/New_York')).toBe('2026-07-01T13:00:00.000Z');
    expect(zonedToIso('2026-03-08', 12 * 60, 'America/New_York')).toBe('2026-03-08T16:00:00.000Z'); // DST start day
    expect(zonedToIso('2026-12-01', 0, 'UTC')).toBe('2026-12-01T00:00:00.000Z');
  });
});
