import { unwrap, withApi } from '@/lib/api/handler';
import { flashcardBulk } from '@/lib/validation';

export const POST = withApi({ schema: flashcardBulk, maxBodyBytes: 512 * 1024, rateLimit: { bucket: 'card_bulk', max: 20, windowSeconds: 3600 } }, async ({ supabase, user, body }) => {
  const rows = body.cards.map((c) => ({ ...c, user_id: user.id }));
  const data = unwrap(await supabase.from('flashcards').insert(rows).select('id'));
  return Response.json({ created: data?.length ?? 0 }, { status: 201 });
});
