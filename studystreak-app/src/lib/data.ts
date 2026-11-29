import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { getAuthenticatedUser } from '@/lib/supabase/server';
import { dayKey } from '@/lib/domain/dates';

export interface Profile {
  id: string;
  username: string | null;
  display_name: string;
  bio: string;
  school: string;
  timezone: string;
  daily_goal_minutes: number;
  focus_minutes: number;
  short_break_minutes: number;
  long_break_minutes: number;
  daily_focus_target: number;
  is_public: boolean;
  show_on_leaderboard: boolean;
  theme: 'light' | 'dark' | 'system';
  xp: number;
  created_at: string;
}

/** Validated user + profile for protected pages. Deduplicated per request. */
export const requireUser = cache(async () => {
  const auth = await getAuthenticatedUser();
  if (!auth) redirect('/login');
  const { data: profile } = await auth.supabase.from('profiles').select('*').eq('id', auth.user.id).single<Profile>();
  if (!profile) redirect('/login?error=link_invalid');
  return { ...auth, profile, today: dayKey(new Date(), profile.timezone) };
});

export type Subject = { id: string; name: string; color: string };

export const getSubjects = cache(async (): Promise<Subject[]> => {
  const { supabase } = await requireUser();
  const { data } = await supabase.from('subjects').select('id, name, color').order('name');
  return data ?? [];
});
