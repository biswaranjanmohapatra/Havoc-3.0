import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import type { ZodType } from 'zod';
import { getAuthenticatedUser } from '@/lib/supabase/server';
import { getSupabaseConfig } from '@/lib/env';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export interface ApiContext<B> {
  req: NextRequest;
  supabase: SupabaseClient;
  user: User;
  body: B;
  params: Record<string, string>;
}

interface Options<B> {
  schema?: ZodType<B>;
  /** Durable per-user rate limit, enforced in Postgres (works across serverless instances). */
  rateLimit?: { bucket: string; max: number; windowSeconds: number };
  maxBodyBytes?: number;
  /** Set for multipart routes that parse the body themselves. */
  rawBody?: boolean;
}

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Rejects cross-site requests to cookie-authenticated endpoints (CSRF defence-in-depth). */
export function assertSameOrigin(req: NextRequest) {
  if (!MUTATING.has(req.method)) return;
  const site = req.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') throw new ApiError(403, 'Cross-site request blocked');
  const origin = req.headers.get('origin');
  if (origin) {
    const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
    let originHost: string;
    try {
      originHost = new URL(origin).host;
    } catch {
      throw new ApiError(403, 'Invalid origin');
    }
    if (!host || originHost !== host) throw new ApiError(403, 'Cross-site request blocked');
  }
}

async function readJson(req: NextRequest, maxBytes: number): Promise<unknown> {
  const len = Number(req.headers.get('content-length') ?? '0');
  if (len > maxBytes) throw new ApiError(413, 'Request body too large');
  const raw = await req.text();
  if (raw.length > maxBytes) throw new ApiError(413, 'Request body too large');
  if (!raw) return {};
  const type = req.headers.get('content-type') ?? '';
  if (!type.toLowerCase().startsWith('application/json')) throw new ApiError(415, 'Expected application/json');
  try {
    return JSON.parse(raw);
  } catch {
    throw new ApiError(400, 'Malformed JSON');
  }
}

/** Maps Postgres/PostgREST errors to safe HTTP responses without leaking internals. */
export function mapDbError(error: { code?: string; message?: string }): ApiError {
  const code = error.code ?? '';
  const message = error.message ?? '';
  // Messages we raise ourselves in SQL are written for users; generic constraint messages are not.
  const ours = !/violates|relation|column|constraint|syntax|function/i.test(message) && message.length < 200;
  switch (code) {
    case '23505':
      return new ApiError(409, ours ? message : 'That already exists');
    case '23503':
      return new ApiError(422, 'A related item was not found');
    case '23514':
    case '22023':
    case '22P02':
    case '22007':
    case '22008':
      return new ApiError(422, ours ? message : 'Some values are not allowed');
    case '42501':
      return new ApiError(403, 'You do not have permission to do that');
    case 'P0002':
    case 'PGRST116':
      return new ApiError(404, ours ? message : 'Not found');
    default:
      console.error('Database error', { code, message });
      return new ApiError(500, 'Something went wrong. Please try again.');
  }
}

export function json(data: unknown, init?: ResponseInit) {
  return NextResponse.json(data, { ...init, headers: { 'Cache-Control': 'no-store', ...init?.headers } });
}

export function withApi<B = undefined>(
  options: Options<B>,
  fn: (ctx: ApiContext<B>) => Promise<Response | unknown>,
) {
  return async (req: NextRequest, segment: { params: Promise<Record<string, string>> }) => {
    try {
      if (!getSupabaseConfig()) throw new ApiError(503, 'StudyStreak is not configured yet (missing Supabase settings).');
      assertSameOrigin(req);

      let body = undefined as B;
      if (MUTATING.has(req.method) && !options.rawBody) {
        const raw = await readJson(req, options.maxBodyBytes ?? 64 * 1024);
        if (options.schema) {
          const parsed = options.schema.safeParse(raw);
          if (!parsed.success) {
            throw new ApiError(
              422,
              'Please check the highlighted fields',
              parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
            );
          }
          body = parsed.data;
        } else {
          body = raw as B;
        }
      } else if (req.method === 'GET' && options.schema) {
        const parsed = options.schema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
        if (!parsed.success) throw new ApiError(422, 'Invalid query parameters');
        body = parsed.data;
      }

      const auth = await getAuthenticatedUser();
      if (!auth) throw new ApiError(401, 'Please sign in again');

      if (options.rateLimit) {
        const { data, error } = await auth.supabase.rpc('check_rate_limit', {
          p_bucket: options.rateLimit.bucket,
          p_max: options.rateLimit.max,
          p_window_seconds: options.rateLimit.windowSeconds,
        });
        if (error) throw mapDbError(error);
        if (data !== true) throw new ApiError(429, 'Too many requests. Please slow down and try again shortly.');
      }

      const params = (await segment?.params) ?? {};
      const result = await fn({ req, supabase: auth.supabase, user: auth.user, body, params });
      if (result instanceof Response) return result;
      return json(result ?? { ok: true });
    } catch (err) {
      if (err instanceof ApiError) {
        return json({ error: err.message, details: err.details }, { status: err.status });
      }
      console.error('Unhandled API error', err);
      return json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
    }
  };
}

/** Throws a mapped ApiError if a Supabase call failed; returns data otherwise. */
export function unwrap<T>(res: { data: T; error: { code?: string; message?: string } | null }): T {
  if (res.error) throw mapDbError(res.error);
  return res.data;
}
