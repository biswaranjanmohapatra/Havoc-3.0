import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { isValidTimeZone } from '@/lib/domain/dates';

/** The user's profile time zone: the single source of truth for "today" and planner times. */
export async function userTimeZone(supabase: SupabaseClient, userId: string): Promise<string> {
  const { data } = await supabase.from('profiles').select('timezone').eq('id', userId).single();
  return data?.timezone && isValidTimeZone(data.timezone) ? data.timezone : 'UTC';
}
