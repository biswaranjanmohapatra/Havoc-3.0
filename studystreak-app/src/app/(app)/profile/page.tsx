import type { Metadata } from 'next';
import Link from 'next/link';
import { ExternalLink, Flame } from 'lucide-react';
import { Card, CardHeader, ProgressBar, StatCard } from '@/components/ui';
import { DynamicIcon } from '@/components/icons';
import { requireUser } from '@/lib/data';
import { getAchievements } from '@/lib/achievements';
import { formatMinutes } from '@/lib/domain/dates';
import { levelProgress } from '@/lib/domain/levels';
import { ProfileForm } from '@/features/account/profile-form';
import { plural } from '@/lib/plural';

export const metadata: Metadata = { title: 'Profile' };

const SOURCE: Record<string, string> = { study: 'Study session', task: 'Task completed', habit: 'Habit check-in', flashcard: 'Flashcard review', achievement: 'Achievement', challenge: 'Challenge' };

export default async function ProfilePage() {
  const { supabase, profile, user } = await requireUser();
  const [stats, achievements, xp] = await Promise.all([
    supabase.rpc('get_my_stats'),
    getAchievements(supabase),
    supabase.from('xp_events').select('source, amount, created_at').order('created_at', { ascending: false }).limit(12),
  ]);
  const s = (stats.data ?? {}) as Record<string, number>;
  const lp = levelProgress(profile.xp);
  const earned = achievements.filter((a) => a.earned_at);
  return (
    <div className="space-y-6">
      <Card className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center">
        <div className="grid size-20 shrink-0 place-items-center rounded-full bg-fg font-display text-3xl font-semibold text-bg">{(profile.display_name || 'S')[0]?.toUpperCase()}</div>
        <div className="flex-1">
          <h1 className="font-display text-3xl font-semibold tracking-tight">{profile.display_name || 'Student'}</h1>
          <p className="text-muted">{profile.username ? `@${profile.username}` : user.email}{profile.school ? ` · ${profile.school}` : ''}</p>
          {profile.bio && <p className="mt-2 max-w-xl text-sm">{profile.bio}</p>}
          <div className="mt-3 max-w-sm">
            <div className="mb-1 flex justify-between text-xs text-muted"><span>Level {lp.level}</span><span className="tabular">{lp.current}/{lp.needed} XP to level {lp.level + 1}</span></div>
            <ProgressBar value={lp.current} max={lp.needed} label="Level progress" />
          </div>
        </div>
        {profile.is_public && profile.username && <Link href={`/u/${profile.username}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">Public profile <ExternalLink className="size-3.5" /></Link>}
      </Card>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total XP" value={profile.xp.toLocaleString()} icon={<DynamicIcon name="sparkles" className="size-4" />} />
        <StatCard label="Study time" value={formatMinutes(s.study_minutes ?? 0)} icon={<DynamicIcon name="clock" className="size-4" />} />
        <StatCard label="Longest streak" value={plural(s.longest_streak ?? 0, 'day')} hint={`Current: ${s.streak_days ?? 0}`} icon={<Flame className="size-4" />} />
        <StatCard label="Achievements" value={`${earned.length}/${achievements.length}`} icon={<DynamicIcon name="trophy" className="size-4" />} />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader title="Achievements" />
          <ul className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-3 xl:grid-cols-4">
            {achievements.map((a) => (
              <li key={a.id} className={`rounded-xl border border-line p-3 text-center ${a.earned_at ? '' : 'opacity-45 grayscale'}`}>
                <div className={`mx-auto grid size-11 place-items-center rounded-full ${a.earned_at ? 'bg-primary-soft text-primary' : 'bg-surface-2 text-subtle'}`}><DynamicIcon name={a.icon} className="size-5" /></div>
                <p className="mt-2 text-xs font-semibold">{a.name}</p>
                <p className="mt-0.5 text-[11px] text-muted">{a.description}</p>
                {a.xp_reward > 0 && <p className="mt-1 text-[11px] font-medium text-primary">+{a.xp_reward} XP</p>}
              </li>
            ))}
          </ul>
        </Card>
        <div className="space-y-4">
          <Card className="p-5"><h2 className="mb-4 text-[15px] font-semibold">Edit profile</h2><ProfileForm profile={profile} /></Card>
          <Card>
            <CardHeader title="Recent XP" />
            <ul className="divide-y divide-line p-2 px-5 pb-3">
              {(xp.data ?? []).length === 0 && <li className="py-3 text-sm text-muted">No XP yet — complete a focus session to start earning.</li>}
              {(xp.data ?? []).map((e, i) => (
                <li key={i} className="flex justify-between py-2 text-sm"><span>{SOURCE[e.source] ?? e.source}</span><span className={`tabular font-medium ${e.amount < 0 ? 'text-danger' : 'text-accent'}`}>{e.amount > 0 ? '+' : ''}{e.amount}</span></li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
