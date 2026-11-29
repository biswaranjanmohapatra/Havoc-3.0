import { ApiError, unwrap, withApi } from '@/lib/api/handler';
import { isValidTimeZone } from '@/lib/domain/dates';
import { profileUpdate } from '@/lib/validation';

export const PATCH = withApi({ schema: profileUpdate, rateLimit: { bucket: 'profile', max: 30, windowSeconds: 60 } }, async ({ supabase, user, body }) => {
  if (body.timezone && !isValidTimeZone(body.timezone)) throw new ApiError(422, 'Unknown time zone');
  if (Object.keys(body).length === 0) throw new ApiError(422, 'Nothing to update');
  const res = await supabase.from('profiles').update(body).eq('id', user.id).select().single();
  if (res.error?.code === '23505') throw new ApiError(409, 'That username is taken');
  return { data: unwrap(res) };
});
