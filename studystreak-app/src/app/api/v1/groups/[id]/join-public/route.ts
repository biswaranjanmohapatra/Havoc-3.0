import { ApiError, unwrap, withApi } from '@/lib/api/handler';
import { idParam } from '@/lib/validation';

/** Join a public group directly (RLS only allows this for groups marked public). */
export const POST = withApi({ rateLimit: { bucket: 'group_join', max: 10, windowSeconds: 600 } }, async ({ supabase, user, params }) => {
  if (!idParam.safeParse(params.id).success) throw new ApiError(404, 'Not found');
  unwrap(await supabase.from('group_members').upsert({ group_id: params.id, user_id: user.id, role: 'member' }, { onConflict: 'group_id,user_id', ignoreDuplicates: true }));
  return { ok: true };
});
