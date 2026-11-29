import { unwrap, withApi } from '@/lib/api/handler';
import { accountDelete } from '@/lib/validation';

/** Permanently deletes the signed-in account and all of its data. Requires typing DELETE. */
export const DELETE = withApi({ schema: accountDelete, rateLimit: { bucket: 'account_delete', max: 3, windowSeconds: 3600 } }, async ({ supabase }) => {
  unwrap(await supabase.rpc('delete_my_account'));
  await supabase.auth.signOut();
  return { ok: true };
});
