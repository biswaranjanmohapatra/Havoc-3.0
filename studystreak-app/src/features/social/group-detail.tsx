'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Copy, Crown, Flag, LogOut, Plus, Trash2, UserMinus } from 'lucide-react';
import { Badge, Button, Card, CardHeader, Field, Input, Modal, PageHeader, ProgressBar, Select, Textarea } from '@/components/ui';
import { useToast } from '@/components/app/toast';
import { formatMinutes } from '@/lib/domain/dates';
import { useApi } from '../shared';
import { useFmt } from '@/lib/client/time';

type Member = { user_id: string; display_name: string; username: string | null; role: string; weekly_minutes: number; current_streak: number; level: number; is_me: boolean };
type Group = { id: string; name: string; description: string; invite_code: string; weekly_goal_minutes: number; is_public: boolean };
type Challenge = { id: string; title: string; metric: string; target: number; ends_at: string };
const METRICS = { study_minutes: 'Study minutes', focus_sessions: 'Focus sessions', tasks_completed: 'Tasks completed', habit_checkins: 'Habit check-ins', cards_reviewed: 'Flashcards reviewed' };

export function GroupDetail({ group, members, isOwner, challenges }: { group: Group; members: Member[]; isOwner: boolean; challenges: Challenge[] }) {
  const router = useRouter();
  const toast = useToast();
  const fmt = useFmt();
  const { run, busy } = useApi();
  const [chOpen, setChOpen] = useState(false);
  const [ch, setCh] = useState({ title: '', description: '', metric: 'study_minutes', target: '300', days: '7' });
  const total = members.reduce((s, m) => s + m.weekly_minutes, 0);
  const goal = group.weekly_goal_minutes * members.length;

  async function createChallenge(e: React.FormEvent) {
    e.preventDefault();
    const start = new Date();
    const end = new Date(start.getTime() + Number(ch.days) * 86_400_000);
    const ok = await run('/api/v1/challenges', { body: { group_id: group.id, title: ch.title, description: ch.description, metric: ch.metric, target: Number(ch.target), xp_reward: 50, starts_at: start.toISOString(), ends_at: end.toISOString() } }, { success: 'Challenge created' });
    if (ok) setChOpen(false);
  }

  return (
    <div>
      <PageHeader title={group.name} description={group.description || undefined}
        actions={isOwner ? (
          <Button variant="outline" onClick={async () => { if (confirm(`Delete "${group.name}" for everyone?`) && (await run(`/api/v1/groups/${group.id}`, { method: 'DELETE' }, { success: 'Group deleted', refresh: false }))) router.push('/groups'); }}><Trash2 className="size-4" /> Delete group</Button>
        ) : (
          <Button variant="outline" onClick={async () => { if (confirm('Leave this group?') && (await run(`/api/v1/groups/${group.id}/leave`, { body: {} }, { success: 'You left the group', refresh: false }))) router.push('/groups'); }}><LogOut className="size-4" /> Leave</Button>
        )} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader title="This week" description="Members ranked by study time since Monday" />
          <ol className="mt-3 divide-y divide-line">
            {members.map((m, i) => (
              <li key={m.user_id} className={`flex items-center gap-3 px-5 py-3 ${m.is_me ? 'bg-primary-soft/40' : ''}`}>
                <span className="tabular w-6 text-center text-sm font-semibold text-muted">{i + 1}</span>
                <span className="grid size-9 place-items-center rounded-full bg-surface-2 text-sm font-semibold">{(m.display_name || '?')[0]?.toUpperCase()}</span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate text-sm font-medium">{m.display_name || 'Student'}{m.is_me && ' (you)'}{m.role === 'owner' && <Crown className="size-3.5 text-warning" aria-label="Owner" />}</p>
                  <p className="text-xs text-muted">Level {m.level} · {m.current_streak}-day streak</p>
                </div>
                <span className="tabular text-sm font-semibold">{formatMinutes(m.weekly_minutes)}</span>
                {isOwner && !m.is_me && <Button size="icon" variant="ghost" aria-label={`Remove ${m.display_name}`} onClick={() => confirm(`Remove ${m.display_name}?`) && run(`/api/v1/groups/${group.id}/members/${m.user_id}`, { method: 'DELETE' }, { success: 'Member removed' })}><UserMinus className="size-4" /></Button>}
              </li>
            ))}
          </ol>
        </Card>
        <div className="space-y-4">
          <Card className="p-5">
            <p className="text-sm text-muted">Group weekly goal</p>
            <p className="tabular mt-1 text-2xl font-semibold">{formatMinutes(total)} <span className="text-base font-normal text-muted">/ {formatMinutes(goal)}</span></p>
            <ProgressBar value={total} max={goal} label="Group weekly goal progress" className="mt-3" />
          </Card>
          <Card className="p-5">
            <p className="text-sm font-medium">Invite code</p>
            <div className="mt-2 flex gap-2">
              <code className="flex-1 rounded-xl bg-surface-2 px-3 py-2 font-mono tracking-wider">{group.invite_code}</code>
              <Button size="icon" variant="outline" aria-label="Copy invite code" onClick={() => navigator.clipboard.writeText(group.invite_code).then(() => toast('Invite code copied'))}><Copy className="size-4" /></Button>
            </div>
            <p className="mt-2 text-xs text-muted">Share it with classmates. Groups hold up to 50 members.</p>
          </Card>
          <Card>
            <CardHeader title="Group challenges" icon={<Flag className="size-4" />} action={isOwner && <Button size="sm" variant="outline" onClick={() => setChOpen(true)}><Plus className="size-4" /> New</Button>} />
            <ul className="space-y-2 p-5">
              {challenges.length === 0 && <li className="text-sm text-muted">{isOwner ? 'Create a challenge for your group.' : 'No group challenges right now.'}</li>}
              {challenges.map((c) => <li key={c.id} className="rounded-xl border border-line p-3 text-sm"><p className="font-medium">{c.title}</p><p className="text-xs text-muted">{c.target} {METRICS[c.metric as keyof typeof METRICS].toLowerCase()} · ends {fmt.date(c.ends_at)}</p></li>)}
              {challenges.length > 0 && <li><a href="/challenges" className="text-sm font-medium text-primary hover:underline">Join on the Challenges page →</a></li>}
            </ul>
          </Card>
          <Badge>{group.is_public ? 'Public group' : 'Private group'}</Badge>
        </div>
      </div>
      <Modal open={chOpen} onClose={() => setChOpen(false)} title="New group challenge" footer={<><Button variant="ghost" onClick={() => setChOpen(false)}>Cancel</Button><Button type="submit" form="ch-form" loading={busy} disabled={ch.title.trim().length < 2}>Create</Button></>}>
        <form id="ch-form" onSubmit={createChallenge} className="space-y-4">
          <Field label="Title" htmlFor="ch-title"><Input id="ch-title" value={ch.title} onChange={(e) => setCh({ ...ch, title: e.target.value })} maxLength={100} placeholder="e.g. Exam week sprint" /></Field>
          <Field label="Description" htmlFor="ch-desc"><Textarea id="ch-desc" value={ch.description} onChange={(e) => setCh({ ...ch, description: e.target.value })} maxLength={500} className="min-h-16" /></Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Measure" htmlFor="ch-metric"><Select id="ch-metric" value={ch.metric} onChange={(e) => setCh({ ...ch, metric: e.target.value })}>{Object.entries(METRICS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
            <Field label="Target" htmlFor="ch-target"><Input id="ch-target" type="number" min={1} value={ch.target} onChange={(e) => setCh({ ...ch, target: e.target.value })} /></Field>
            <Field label="Days" htmlFor="ch-days"><Input id="ch-days" type="number" min={1} max={31} value={ch.days} onChange={(e) => setCh({ ...ch, days: e.target.value })} /></Field>
          </div>
        </form>
      </Modal>
    </div>
  );
}
