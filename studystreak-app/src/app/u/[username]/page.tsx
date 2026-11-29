import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Clock, Flame, Trophy } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { getSupabaseConfig } from '@/lib/env';
import { Logo } from '@/components/app/logo';
import { DynamicIcon } from '@/components/icons';
import { formatMinutes } from '@/lib/domain/dates';

type PublicProfile = { username: string; display_name: string; bio: string; school: string; joined: string; xp: number; level: number; study_minutes: number; current_streak: number; longest_streak: number; tasks_completed: number; achievements: { name: string; icon: string; description: string; earned_at: string }[] };

async function load(username: string): Promise<PublicProfile | null> {
  if (!getSupabaseConfig() || !/^[a-z0-9_]{3,24}$/.test(username)) return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc('get_public_profile', { p_username: username });
  return (data as PublicProfile | null) ?? null;
}

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const p = await load((await params).username);
  return p ? { title: `${p.display_name || p.username} on StudyStreak`, robots: { index: false } } : { title: 'Profile not found', robots: { index: false } };
}

export default async function PublicProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const p = await load((await params).username);
  if (!p) notFound();
  return (
    <div className="mx-auto max-w-3xl px-5 py-8">
      <Logo />
      <div className="mt-10 rounded-3xl border border-line bg-surface p-8 shadow-card">
        <div className="flex items-center gap-5">
          <div className="grid size-20 place-items-center rounded-full bg-fg font-display text-3xl font-semibold text-bg">{(p.display_name || p.username)[0]?.toUpperCase()}</div>
          <div>
            <h1 className="font-display text-3xl font-semibold">{p.display_name || p.username}</h1>
            <p className="text-muted">@{p.username}{p.school ? ` · ${p.school}` : ''} · Level {p.level}</p>
          </div>
        </div>
        {p.bio && <p className="mt-5">{p.bio}</p>}
        <div className="mt-6 grid grid-cols-3 gap-3 text-center">
          <div className="rounded-2xl bg-surface-2 p-4"><Flame className="mx-auto size-5 text-primary" /><p className="tabular mt-1 text-xl font-semibold">{p.current_streak}</p><p className="text-xs text-muted">day streak</p></div>
          <div className="rounded-2xl bg-surface-2 p-4"><Clock className="mx-auto size-5 text-primary" /><p className="tabular mt-1 text-xl font-semibold">{formatMinutes(p.study_minutes)}</p><p className="text-xs text-muted">studied</p></div>
          <div className="rounded-2xl bg-surface-2 p-4"><Trophy className="mx-auto size-5 text-primary" /><p className="tabular mt-1 text-xl font-semibold">{p.xp.toLocaleString()}</p><p className="text-xs text-muted">XP</p></div>
        </div>
        {p.achievements.length > 0 && (
          <>
            <h2 className="mt-8 mb-3 font-semibold">Achievements</h2>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {p.achievements.map((a) => <li key={a.name} className="flex items-center gap-3 rounded-xl border border-line p-3"><DynamicIcon name={a.icon} className="size-5 shrink-0 text-primary" /><span className="text-sm font-medium">{a.name}</span></li>)}
            </ul>
          </>
        )}
      </div>
      <p className="mt-6 text-center text-sm text-muted">Build your own study streak — <Link href="/register" className="font-medium text-primary hover:underline">join StudyStreak</Link></p>
    </div>
  );
}
