'use client';
import { useState } from 'react';
import { Flag, Gift, Users } from 'lucide-react';
import { Badge, Button, Card, EmptyState, PageHeader, ProgressBar } from '@/components/ui';
import { formatMinutes } from '@/lib/domain/dates';
import { useApi } from '../shared';

type Challenge = { id: string; title: string; description: string; metric: string; target: number; xp_reward: number; ends_at: string; group_name: string | null; joined: boolean; completed_at: string | null; progress: number; participants: number };
const fmtValue = (metric: string, v: number) => (metric === 'study_minutes' ? formatMinutes(v) : v.toLocaleString('en-US'));

export function Challenges({ challenges }: { challenges: Challenge[] }) {
  const { run, busy } = useApi();
  const [now] = useState(() => Date.now());
  const active = challenges.filter((c) => Date.parse(c.ends_at) > now);
  const ended = challenges.filter((c) => Date.parse(c.ends_at) <= now);
  const days = (iso: string) => Math.max(0, Math.ceil((Date.parse(iso) - now) / 86_400_000));

  const card = (c: Challenge) => {
    const pct = Math.min(1, c.progress / c.target);
    const ready = c.joined && !c.completed_at && c.progress >= c.target;
    return (
      <Card key={c.id} className="flex flex-col p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-semibold">{c.title}</h2>
            {c.group_name && <p className="mt-0.5 flex items-center gap-1 text-xs text-muted"><Users className="size-3" />{c.group_name}</p>}
          </div>
          <Badge tone="warning"><Gift className="size-3" />{c.xp_reward} XP</Badge>
        </div>
        <p className="mt-2 flex-1 text-sm text-muted">{c.description}</p>
        <div className="mt-4">
          <div className="mb-1 flex justify-between text-xs text-muted"><span className="tabular">{fmtValue(c.metric, c.progress)} / {fmtValue(c.metric, c.target)}</span><span>{days(c.ends_at)} day{days(c.ends_at) === 1 ? '' : 's'} left</span></div>
          <ProgressBar value={pct} label={`${c.title} progress`} tone={c.completed_at ? 'accent' : 'primary'} />
        </div>
        <div className="mt-4 flex items-center justify-between gap-2">
          <span className="text-xs text-muted">{c.participants} joined</span>
          {c.completed_at ? <Badge tone="accent">Completed</Badge>
            : ready ? <Button size="sm" onClick={() => run(`/api/v1/challenges/${c.id}/claim`, { body: {} }, { success: `Challenge complete! +${c.xp_reward} XP` })} loading={busy}>Claim reward</Button>
            : c.joined ? <Button size="sm" variant="ghost" onClick={() => run(`/api/v1/challenges/${c.id}/join`, { method: 'DELETE' }, { success: 'Left challenge' })}>Leave</Button>
            : Date.parse(c.ends_at) > now && <Button size="sm" variant="outline" onClick={() => run(`/api/v1/challenges/${c.id}/join`, { body: {} }, { success: 'Challenge joined' })}>Join</Button>}
        </div>
      </Card>
    );
  };

  return (
    <div>
      <PageHeader title="Challenges" description="New weekly challenges every Monday. Progress counts everything you do this week — join, finish, then claim your XP." />
      {challenges.length === 0 ? <Card><EmptyState icon={<Flag className="size-6" />} title="No challenges" description="Check back on Monday." /></Card> : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{active.map(card)}</div>
          {ended.length > 0 && (<><h2 className="mt-8 mb-3 text-sm font-semibold tracking-wider text-subtle uppercase">Recently ended</h2><div className="grid gap-4 opacity-75 sm:grid-cols-2 lg:grid-cols-3">{ended.map(card)}</div></>)}
        </>
      )}
    </div>
  );
}
