import { ApiError, unwrap, withApi } from '@/lib/api/handler';
import { habitToggle, idParam } from '@/lib/validation';

/** Toggles a habit check-in for a day. The DB only allows the last 7 days. */
export const POST = withApi({ schema: habitToggle, rateLimit: { bucket: 'habit_toggle', max: 120, windowSeconds: 60 } }, async ({ supabase, user, body, params }) => {
  if (!idParam.safeParse(params.id).success) throw new ApiError(404, 'Not found');
  const existing = unwrap(await supabase.from('habit_completions').select('id').eq('habit_id', params.id).eq('completed_on', body.date).maybeSingle());
  if (existing) {
    unwrap(await supabase.from('habit_completions').delete().eq('id', existing.id));
    return { completed: false };
  }
  unwrap(await supabase.from('habit_completions').insert({ habit_id: params.id, user_id: user.id, completed_on: body.date }));
  return { completed: true };
});
