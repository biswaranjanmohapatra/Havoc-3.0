'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Crown, Flame, Medal, Trophy } from 'lucide-react';
import { Card, EmptyState, PageHeader, Tabs } from '@/components/ui';
import { cn } from '@/lib/cn';

type Row = { rank: number; user_id: string; display_name: string; username: string | null; score: number; level: number; current_streak: number; is_me: boolean };

export function Leaderboard({ week, all, visible }: { week: Row[]; all: Row[]; visible: boolean }) {
  const [scope, setScope] = useState<'week' | 'all'>('week');
  const rows = scope === 'week' ? week : all;
  return (
    <div>
      <PageHeader title="Leaderboard" description="XP earned from studying, completing tasks, habits, reviews and challenges." />
      {!visible && (
        <div className="mb-4 rounded-xl bg-surface-2 p-4 text-sm text-muted">You&apos;re hidden from other students&apos; leaderboards (you can still see your own rank). Change this in <Link href="/settings" className="font-medium text-primary underline">Settings</Link>.</div>
      )}
      <div className="mb-4"><Tabs label="Period" value={scope} onChange={setScope} options={[{ value: 'week', label: 'This week' }, { value: 'all', label: 'All time' }]} /></div>
      <Card>
        {rows.length === 0 ? (
          <EmptyState icon={<Trophy className="size-6" />} title="No scores yet" description="Study this week to get on the board." />
        ) : (
          <ol className="divide-y divide-line">
            {rows.map((r) => (
              <li key={r.user_id} className={cn('flex items-center gap-3 px-5 py-3', r.is_me && 'bg-primary-soft/50')}>
                <span className="grid w-8 place-items-center">
                  {r.rank === 1 ? <Crown className="size-5 text-warning" aria-label="First" /> : r.rank <= 3 ? <Medal className={cn('size-5', r.rank === 2 ? 'text-subtle' : 'text-primary')} aria-label={`Rank ${r.rank}`} /> : <span className="tabular text-sm font-semibold text-muted">{r.rank}</span>}
                </span>
                <span className="grid size-9 place-items-center rounded-full bg-surface-2 text-sm font-semibold">{r.display_name[0]?.toUpperCase()}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{r.username ? <Link href={`/u/${r.username}`} className="hover:underline">{r.display_name}</Link> : r.display_name}{r.is_me && <span className="text-muted"> (you)</span>}</p>
                  <p className="flex items-center gap-2 text-xs text-muted">Level {r.level}<span className="flex items-center gap-0.5"><Flame className="size-3 text-primary" />{r.current_streak}</span></p>
                </div>
                <span className="tabular text-sm font-semibold">{r.score.toLocaleString('en-US')} XP</span>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}
