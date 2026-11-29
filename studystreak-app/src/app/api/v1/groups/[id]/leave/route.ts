import { ApiError, unwrap, withApi } from '@/lib/api/handler';
import { idParam } from '@/lib/validation';

export const POST = withApi({}, async ({ supabase, user, params }) => {
  if (!idParam.safeParse(params.id).success) throw new ApiError(404, 'Not found');
  const removed = unwrap(await supabase.from('group_members').delete().eq('group_id', params.id).eq('user_id', user.id).select('user_id'));
  if (!removed?.length) throw new ApiError(422, 'Owners cannot leave their own group. Delete it instead.');
  return { ok: true };
});
