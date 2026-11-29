import { unwrap, withApi } from '@/lib/api/handler';
import { groupJoin } from '@/lib/validation';

export const POST = withApi({ schema: groupJoin, rateLimit: { bucket: 'group_join', max: 10, windowSeconds: 600 } }, async ({ supabase, body }) => {
  const groupId = unwrap(await supabase.rpc('join_group_by_code', { p_code: body.code }));
  return { group_id: groupId };
});
