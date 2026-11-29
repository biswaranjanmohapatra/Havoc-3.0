import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextRequest } from 'next/server';

vi.mock('server-only', () => ({}));

import { safeNextPath, isProtectedPath, isAuthPage } from './routes';
import { hitRateLimit, resetRateLimits } from './rate-limit';
import { extractText } from './upload';
import * as v from './validation';
import { registerSchema, password } from './auth-schemas';
import { ApiError, assertSameOrigin, mapDbError } from './api/handler';
import { builtin, runAssistant } from './ai/assistant';

function req(method: string, headers: Record<string, string>): NextRequest {
  return { method, headers: new Headers(headers) } as unknown as NextRequest;
}

describe('open-redirect protection', () => {
  it.each([
    ['/tasks', '/tasks'],
    ['/planner?week=2026-12-01', '/planner?week=2026-12-01'],
    ['//evil.com', '/dashboard'],
    ['/\\evil.com', '/dashboard'],
    ['https://evil.com', '/dashboard'],
    ['javascript:alert(1)', '/dashboard'],
    ['/x\r\nSet-Cookie: a=b', '/dashboard'],
    [null, '/dashboard'],
  ])('safeNextPath(%j) → %s', (input, out) => {
    expect(safeNextPath(input)).toBe(out);
  });
  it('classifies routes', () => {
    expect(isProtectedPath('/tasks')).toBe(true);
    expect(isProtectedPath('/groups/abc')).toBe(true);
    expect(isProtectedPath('/tasksx')).toBe(false);
    expect(isProtectedPath('/')).toBe(false);
    expect(isAuthPage('/login')).toBe(true);
    expect(isAuthPage('/reset-password')).toBe(false);
  });
});

describe('CSRF origin check', () => {
  it('allows same-origin and safe methods', () => {
    expect(() => assertSameOrigin(req('POST', { origin: 'https://app.test', host: 'app.test' }))).not.toThrow();
    expect(() => assertSameOrigin(req('GET', { origin: 'https://evil.test', host: 'app.test' }))).not.toThrow();
    expect(() => assertSameOrigin(req('POST', { 'sec-fetch-site': 'same-origin', host: 'app.test' }))).not.toThrow();
  });
  it('blocks cross-site writes', () => {
    expect(() => assertSameOrigin(req('POST', { origin: 'https://evil.test', host: 'app.test' }))).toThrow(ApiError);
    expect(() => assertSameOrigin(req('DELETE', { 'sec-fetch-site': 'cross-site', host: 'app.test' }))).toThrow(ApiError);
    expect(() => assertSameOrigin(req('PATCH', { origin: 'not a url', host: 'app.test' }))).toThrow(ApiError);
  });
});

describe('database error mapping never leaks internals', () => {
  it('maps codes to safe statuses', () => {
    expect(mapDbError({ code: '23505', message: 'duplicate key value violates unique constraint "x"' })).toMatchObject({ status: 409, message: 'That already exists' });
    expect(mapDbError({ code: '23503', message: 'insert or update on table violates foreign key constraint' })).toMatchObject({ status: 422 });
    expect(mapDbError({ code: '42501', message: 'permission denied for table profiles' })).toMatchObject({ status: 403 });
    expect(mapDbError({ code: '23514', message: 'new row for relation "x" violates check constraint "y"' }).message).toBe('Some values are not allowed');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(mapDbError({ code: 'XX000', message: 'internal detail' })).toMatchObject({ status: 500, message: 'Something went wrong. Please try again.' });
  });
  it('passes through our own human-readable SQL messages', () => {
    expect(mapDbError({ code: '23514', message: 'Habits can only be checked in for the last 7 days' }).message).toBe('Habits can only be checked in for the last 7 days');
    expect(mapDbError({ code: 'P0002', message: 'Invite code not found' })).toMatchObject({ status: 404, message: 'Invite code not found' });
  });
});

describe('validation schemas', () => {
  it('rejects unknown fields (no mass assignment of user_id / xp)', () => {
    expect(v.taskCreate.safeParse({ title: 'x', user_id: '00000000-0000-0000-0000-000000000000' }).success).toBe(false);
    expect(v.profileUpdate.safeParse({ xp: 99999 }).success).toBe(false);
    expect(v.flashcardUpdate.safeParse({ review_count: 1000 }).success).toBe(false);
  });
  it('validates and trims task input', () => {
    const r = v.taskCreate.parse({ title: '  Read  ', priority: 'high', due_at: '2026-12-01T10:00:00Z' });
    expect(r.title).toBe('Read');
    expect(v.taskCreate.safeParse({ title: '' }).success).toBe(false);
    expect(v.taskCreate.safeParse({ title: 'x', priority: 'critical' }).success).toBe(false);
    expect(v.taskCreate.safeParse({ title: 'x', estimated_minutes: 2 }).success).toBe(false);
  });
  it('only allows http(s) resource links', () => {
    expect(v.noteCreate.safeParse({ title: 'n', resources: [{ label: 'a', url: 'https://example.com' }] }).success).toBe(true);
    expect(v.noteCreate.safeParse({ title: 'n', resources: [{ label: 'a', url: 'javascript:alert(1)' }] }).success).toBe(false);
    expect(v.noteCreate.safeParse({ title: 'n', resources: [{ label: 'a', url: 'data:text/html,x' }] }).success).toBe(false);
  });
  it('rejects future and over-long sessions', () => {
    expect(v.sessionCreate.safeParse({ duration_minutes: 30, started_at: new Date(Date.now() - 60_000).toISOString() }).success).toBe(true);
    expect(v.sessionCreate.safeParse({ duration_minutes: 30, started_at: new Date(Date.now() + 3_600_000).toISOString() }).success).toBe(false);
    expect(v.sessionCreate.safeParse({ duration_minutes: 241, started_at: new Date().toISOString() }).success).toBe(false);
  });
  it('validates AI requests by action', () => {
    expect(v.aiRequest.safeParse({ action: 'breakdown', topic: 'Cells', total_minutes: 120 }).success).toBe(true);
    expect(v.aiRequest.safeParse({ action: 'shell', cmd: 'rm -rf' }).success).toBe(false);
    expect(v.aiRequest.safeParse({ action: 'questions', text: 'x'.repeat(30_001), count: 5 }).success).toBe(false);
  });
  it('quiz and challenge cross-field rules', () => {
    expect(v.quizAttemptCreate.safeParse({ total: 5, correct: 6 }).success).toBe(false);
    const start = new Date().toISOString();
    const long = new Date(Date.now() + 40 * 86_400_000).toISOString();
    expect(v.groupChallengeCreate.safeParse({ group_id: '00000000-0000-4000-8000-000000000000', title: 'Sprint', metric: 'study_minutes', target: 100, starts_at: start, ends_at: long }).success).toBe(false);
  });
  it('enforces password policy and matching confirmation', () => {
    expect(password.safeParse('short1').success).toBe(false);
    expect(password.safeParse('longpassword').success).toBe(false);
    expect(password.safeParse('StudyHard123').success).toBe(true);
    const base = { display_name: 'A', email: 'a@b.co', password: 'StudyHard123', terms: 'on' };
    expect(registerSchema.safeParse({ ...base, confirm: 'StudyHard124' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, confirm: 'StudyHard123' }).success).toBe(true);
    expect(registerSchema.safeParse({ ...base, confirm: 'StudyHard123', terms: undefined }).success).toBe(false);
  });
});

describe('auth rate limiter', () => {
  beforeEach(() => resetRateLimits());
  it('allows up to max per window, then blocks until reset', () => {
    const t = 1_000_000;
    expect(hitRateLimit('k', 2, 1000, t).ok).toBe(true);
    expect(hitRateLimit('k', 2, 1000, t + 1).ok).toBe(true);
    const blocked = hitRateLimit('k', 2, 1000, t + 2);
    expect(blocked).toEqual({ ok: false, retryAfterSec: 1 });
    expect(hitRateLimit('other', 2, 1000, t + 2).ok).toBe(true);
    expect(hitRateLimit('k', 2, 1000, t + 1001).ok).toBe(true);
  });
});

describe('upload text extraction', () => {
  const file = (content: BlobPart, name: string, type = 'text/plain') => new File([content], name, { type });
  it('accepts plain text and normalises newlines', async () => {
    expect(await extractText(file('Line 1\r\nLine 2', 'notes.md', 'text/markdown'))).toEqual({ ok: true, name: 'notes.md', text: 'Line 1\nLine 2' });
  });
  it('rejects other types, binary content, empty and oversized files', async () => {
    expect(await extractText(file('%PDF-1.7', 'notes.pdf', 'application/pdf'))).toMatchObject({ ok: false, status: 415 });
    expect(await extractText(file('<script>', 'x.html', 'text/html'))).toMatchObject({ ok: false, status: 415 });
    expect(await extractText(file(new Uint8Array([104, 0, 105]), 'bin.txt'))).toMatchObject({ ok: false, status: 415 });
    expect(await extractText(file(new Uint8Array([0xff, 0xfe, 0xfd]), 'bad.txt'))).toMatchObject({ ok: false, status: 415 });
    expect(await extractText(file('', 'empty.txt'))).toMatchObject({ ok: false, status: 422 });
    expect(await extractText(file('a'.repeat(600 * 1024), 'big.txt'))).toMatchObject({ ok: false, status: 413 });
    expect(await extractText(null)).toMatchObject({ ok: false, status: 422 });
  });
});

describe('AI assistant without an API key', () => {
  it('falls back to the built-in generators with a clear notice', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', '');
    const res = await runAssistant({ action: 'breakdown', topic: 'Photosynthesis', total_minutes: 100 }, '2026-12-01');
    expect(res.source).toBe('builtin');
    expect(res.notice).toMatch(/not configured/);
    expect(res.result.action).toBe('breakdown');
    vi.unstubAllEnvs();
  });
  it('every action has a working fallback', () => {
    const today = '2026-12-01';
    const tt = builtin({ action: 'timetable', subjects: [{ name: 'Maths', weight: 3 }], minutes_per_weekday: [60, 60, 60, 60, 60, 0, 0] }, today);
    expect(tt.action === 'timetable' && tt.data.days.map((d) => d.blocks.reduce((s, b) => s + b.minutes, 0))).toEqual([45, 45, 45, 45, 45, 0, 0]);
    const plan = builtin({ action: 'study_plan', goal: 'Pass', topics: ['A', 'B'], daily_minutes: 60, exam_date: '2026-12-10' }, today);
    expect(plan.action === 'study_plan' && plan.data.days.length).toBeGreaterThan(0);
    const rev = builtin({ action: 'revision', topics: ['A'], start_date: today }, today);
    expect(rev.action === 'revision' && rev.data.schedule[0]!.dates).toEqual(['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-08', '2026-12-15', '2026-12-31']);
    const sum = builtin({ action: 'summarize', text: 'Cells are the basic unit of life. Cells contain organelles. Organelles perform functions in cells.' }, today);
    expect(sum.action === 'summarize' && sum.data.summary.length).toBeGreaterThan(0);
  });
});

import { parseSupabaseConfig } from './env';
describe('Supabase config parsing', () => {
  it('accepts real URLs and tolerates quotes/whitespace', () => {
    expect(parseSupabaseConfig('https://abc.supabase.co/', 'key')).toEqual({ url: 'https://abc.supabase.co', anonKey: 'key' });
    expect(parseSupabaseConfig(' "https://abc.supabase.co" ', " 'key' ")).toEqual({ url: 'https://abc.supabase.co', anonKey: 'key' });
  });
  it('rejects placeholders and missing values instead of crashing', () => {
    expect(parseSupabaseConfig('your-project-url', 'key')).toBeNull();
    expect(parseSupabaseConfig('abc.supabase.co', 'key')).toBeNull();
    expect(parseSupabaseConfig('https://abc.supabase.co', '')).toBeNull();
    expect(parseSupabaseConfig(undefined, undefined)).toBeNull();
  });
});
