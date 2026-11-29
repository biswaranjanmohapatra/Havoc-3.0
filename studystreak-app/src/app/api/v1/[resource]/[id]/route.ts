import { ApiError, unwrap, withApi } from '@/lib/api/handler';
import { getResource } from '@/lib/api/resources';
import { idParam, notificationUpdate } from '@/lib/validation';

function resolve(params: Record<string, string>) {
  const res = getResource(params.resource ?? '');
  if (!res) throw new ApiError(404, 'Unknown resource');
  if (!idParam.safeParse(params.id).success) throw new ApiError(404, 'Not found');
  return res;
}

export const PATCH = withApi<unknown>({}, async ({ supabase, params, body: raw }) => {
  const res = resolve(params);
  const schema = params.resource === 'notifications' ? null : res.update;
  if (!schema && params.resource !== 'notifications') throw new ApiError(405, 'This item cannot be edited');
  let patch: Record<string, unknown>;
  if (params.resource === 'notifications') {
    const p = notificationUpdate.safeParse(raw);
    if (!p.success) throw new ApiError(422, 'Invalid update');
    patch = { read_at: p.data.read ? new Date().toISOString() : null };
  } else {
    const p = schema!.safeParse(raw);
    if (!p.success) throw new ApiError(422, 'Please check the highlighted fields', p.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
    patch = p.data;
  }
  if (Object.keys(patch).length === 0) throw new ApiError(422, 'Nothing to update');
  const data = unwrap(await supabase.from(res.table).update(patch).eq('id', params.id).select().maybeSingle());
  if (!data) throw new ApiError(404, 'Not found');
  return { data };
});

export const DELETE = withApi({}, async ({ supabase, params }) => {
  const res = resolve(params);
  if (!res.allowDelete) throw new ApiError(405, 'This item cannot be deleted');
  const data = unwrap(await supabase.from(res.table).delete().eq('id', params.id).select('id'));
  if (!data || data.length === 0) throw new ApiError(404, 'Not found');
  return { ok: true };
});
