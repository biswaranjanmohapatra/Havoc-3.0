import { ApiError, unwrap, withApi } from '@/lib/api/handler';
import { flashcardReview, idParam } from '@/lib/validation';

/** SM-2 review. Scheduling and XP are computed in the database (review_flashcard). */
export const POST = withApi({ schema: flashcardReview, rateLimit: { bucket: 'card_review', max: 240, windowSeconds: 60 } }, async ({ supabase, body, params }) => {
  if (!idParam.safeParse(params.id).success) throw new ApiError(404, 'Not found');
  const data = unwrap(await supabase.rpc('review_flashcard', { p_card: params.id, p_quality: body.quality }));
  return { data };
});
