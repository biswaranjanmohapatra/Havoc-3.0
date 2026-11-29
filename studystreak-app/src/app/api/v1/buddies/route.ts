import { unwrap, withApi } from '@/lib/api/handler';
import { buddyRequest } from '@/lib/validation';

export const GET = withApi({}, async ({ supabase }) => ({ data: unwrap(await supabase.rpc('get_buddies')) }));

export const POST = withApi({ schema: buddyRequest, rateLimit: { bucket: 'buddy_request', max: 20, windowSeconds: 3600 } }, async ({ supabase, body }) => {
  const id = unwrap(await supabase.rpc('send_buddy_request', { p_username: body.username }));
  return Response.json({ id }, { status: 201 });
});
