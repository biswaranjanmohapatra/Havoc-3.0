import { unwrap, withApi } from '@/lib/api/handler';

export const POST = withApi({}, async ({ supabase }) => {
  unwrap(await supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null));
  return { ok: true };
});
