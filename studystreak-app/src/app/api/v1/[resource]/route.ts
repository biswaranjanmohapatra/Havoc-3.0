import { ApiError, unwrap, withApi } from '@/lib/api/handler';
import { getResource } from '@/lib/api/resources';

export const GET = withApi({}, async ({ supabase, params, req }) => {
  const res = getResource(params.resource ?? '');
  if (!res) throw new ApiError(404, 'Unknown resource');
  const limit = Math.min(500, Math.max(1, Number(req.nextUrl.searchParams.get('limit') ?? 200) || 200));
  // RLS restricts rows to the signed-in user; no client filter can widen that.
  const data = unwrap(
    await supabase.from(res.table).select('*').order(res.order.column, { ascending: res.order.ascending, nullsFirst: false }).limit(limit),
  );
  return { data };
});

export const POST = withApi<unknown>({}, async ({ supabase, user, params, body: raw }) => {
  const res = getResource(params.resource ?? '');
  if (!res?.create) throw new ApiError(404, 'Unknown resource');
  const { data: allowed } = await supabase.rpc('check_rate_limit', { p_bucket: `write:${params.resource}`.replace(/-/g, '_'), p_max: res.writeLimit, p_window_seconds: 60 });
  if (allowed !== true) throw new ApiError(429, 'Too many requests. Please slow down.');
  const parsed = res.create.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(422, 'Please check the highlighted fields', parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
  }
  const row = { ...parsed.data, ...(res.ownerColumn ? { [res.ownerColumn]: user.id } : {}) };
  const data = unwrap(await supabase.from(res.table).insert(row).select().single());
  return Response.json({ data }, { status: 201 });
});
