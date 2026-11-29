import { unwrap, withApi } from '@/lib/api/handler';
import { plannerBulk } from '@/lib/validation';

export const POST = withApi({ schema: plannerBulk, maxBodyBytes: 256 * 1024, rateLimit: { bucket: 'planner_bulk', max: 20, windowSeconds: 600 } }, async ({ supabase, user, body }) => {
  const data = unwrap(await supabase.from('planner_blocks').insert(body.blocks.map((b) => ({ ...b, user_id: user.id }))).select('id'));
  return Response.json({ created: data?.length ?? 0 }, { status: 201 });
});
