import { ApiError, unwrap, withApi } from '@/lib/api/handler';
import { idParam } from '@/lib/validation';

/** Accept an incoming request (RLS: only the addressee can). */
export const PATCH = withApi({}, async ({ supabase, params }) => {
  if (!idParam.safeParse(params.id).success) throw new ApiError(404, 'Not found');
  const data = unwrap(await supabase.from('study_buddies').update({ status: 'accepted' }).eq('id', params.id).select('id').maybeSingle());
  if (!data) throw new ApiError(404, 'Request not found');
  return { ok: true };
});

export const DELETE = withApi({}, async ({ supabase, params }) => {
  if (!idParam.safeParse(params.id).success) throw new ApiError(404, 'Not found');
  unwrap(await supabase.from('study_buddies').delete().eq('id', params.id));
  return { ok: true };
});
