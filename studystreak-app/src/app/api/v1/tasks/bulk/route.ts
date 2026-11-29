import { unwrap, withApi } from '@/lib/api/handler';
import { taskBulk } from '@/lib/validation';

export const POST = withApi({ schema: taskBulk, maxBodyBytes: 256 * 1024, rateLimit: { bucket: 'task_bulk', max: 20, windowSeconds: 600 } }, async ({ supabase, user, body }) => {
  const data = unwrap(await supabase.from('study_tasks').insert(body.tasks.map((t) => ({ ...t, user_id: user.id }))).select('id'));
  return Response.json({ created: data?.length ?? 0 }, { status: 201 });
});
