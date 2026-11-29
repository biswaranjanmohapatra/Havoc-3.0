import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';

export async function getAchievements(supabase: SupabaseClient, codes?: string[]) {
  let q = supabase.from('achievements').select('id, code, name, description, icon, metric, threshold, xp_reward').order('sort_order');
  if (codes) q = q.in('code', codes);
  const [{ data: all }, { data: mine }] = await Promise.all([q, supabase.from('user_achievements').select('achievement_id, earned_at')]);
  const earned = new Map((mine ?? []).map((m) => [m.achievement_id, m.earned_at as string]));
  return (all ?? []).map((a) => ({ ...a, earned_at: earned.get(a.id) ?? null }));
}
