import { ApiError, unwrap, withApi } from '@/lib/api/handler';
import { idParam } from '@/lib/validation';

export const POST = withApi({ rateLimit: { bucket: 'challenge_claim', max: 30, windowSeconds: 60 } }, async ({ supabase, params }) => {
  if (!idParam.safeParse(params.id).success) throw new ApiError(404, 'Not found');
  const xp = unwrap(await supabase.rpc('claim_challenge', { p_challenge: params.id }));
  return { xp };
});
