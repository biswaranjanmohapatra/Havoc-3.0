import { unwrap, withApi } from '@/lib/api/handler';

/** Generates due reminders (idempotent) and returns the latest notifications. */
export const POST = withApi({ rateLimit: { bucket: 'reminders', max: 30, windowSeconds: 300 } }, async ({ supabase }) => {
  unwrap(await supabase.rpc('generate_reminders'));
  const data = unwrap(await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(30));
  return { data };
});
