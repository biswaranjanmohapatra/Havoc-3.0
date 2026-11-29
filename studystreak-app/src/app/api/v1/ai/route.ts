import { withApi } from '@/lib/api/handler';
import { runAssistant } from '@/lib/ai/assistant';
import { dayKey } from '@/lib/domain/dates';
import { userTimeZone } from '@/lib/api/user-tz';
import { aiRequest } from '@/lib/validation';

export const maxDuration = 120;

export const POST = withApi(
  { schema: aiRequest, maxBodyBytes: 256 * 1024, rateLimit: { bucket: 'ai', max: 20, windowSeconds: 3600 } },
  async ({ body, supabase, user }) => {
    const today = dayKey(new Date(), await userTimeZone(supabase, user.id));
    return runAssistant(body, today);
  },
);
