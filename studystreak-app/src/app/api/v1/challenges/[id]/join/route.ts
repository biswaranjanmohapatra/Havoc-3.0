import { ApiError, unwrap, withApi } from '@/lib/api/handler';
import { idParam } from '@/lib/validation';

export const POST = withApi({}, async ({ supabase, user, params }) => {
  if (!idParam.safeParse(params.id).success) throw new ApiError(404, 'Not found');
  unwrap(await supabase.from('challenge_participants').insert({ challenge_id: params.id, user_id: user.id }));
  return { joined: true };
});

export const DELETE = withApi({}, async ({ supabase, user, params }) => {
  if (!idParam.safeParse(params.id).success) throw new ApiError(404, 'Not found');
  unwrap(await supabase.from('challenge_participants').delete().eq('challenge_id', params.id).eq('user_id', user.id));
  return { joined: false };
});
