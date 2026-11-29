import type { Metadata } from 'next';
import { requireUser } from '@/lib/data';
import { addDays } from '@/lib/domain/dates';
import { getAchievements } from '@/lib/achievements';
import { HabitTracker } from '@/features/habits/habit-tracker';

export const metadata: Metadata = { title: 'Habit Tracker' };

export default async function HabitsPage() {
  const { supabase, today } = await requireUser();
  const [habits, completions, achievements] = await Promise.all([
    supabase.from('study_habits').select('*').order('created_at'),
    supabase.from('habit_completions').select('habit_id, completed_on').gte('completed_on', addDays(today, -120)).limit(5000),
    getAchievements(supabase, ['streak_3', 'streak_7', 'streak_30', 'habits_30', 'first_session', 'focus_10']),
  ]);
  return <HabitTracker habits={habits.data ?? []} completions={completions.data ?? []} today={today} achievements={achievements} />;
}
