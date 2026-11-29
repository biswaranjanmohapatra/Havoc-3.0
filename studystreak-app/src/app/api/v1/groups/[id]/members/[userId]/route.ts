import { ApiError, unwrap, withApi } from '@/lib/api/handler';
import { idParam } from '@/lib/validation';

/** Group owner removes a member (RLS allows only the owner, and never the owner row). */
export const DELETE = withApi({}, async ({ supabase, params }) => {
  if (!idParam.safeParse(params.id).success || !idParam.safeParse(params.userId).success) throw new ApiError(404, 'Not found');
  const removed = unwrap(await supabase.from('group_members').delete().eq('group_id', params.id).eq('user_id', params.userId).select('user_id'));
  if (!removed?.length) throw new ApiError(403, 'You cannot remove this member');
  return { ok: true };
});
