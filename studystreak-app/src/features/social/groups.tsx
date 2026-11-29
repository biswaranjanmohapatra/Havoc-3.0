'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, Globe, Lock, LogIn, Plus, UserPlus, Users, X } from 'lucide-react';
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, Modal, PageHeader, Switch, Textarea } from '@/components/ui';
import { formatMinutes } from '@/lib/domain/dates';
import { useApi } from '../shared';

type Group = { id: string; name: string; description: string; is_public: boolean; weekly_goal_minutes: number; role?: string };
type Buddy = { id: string; status: 'pending' | 'accepted'; direction: 'incoming' | 'outgoing'; display_name: string; username: string | null; weekly_minutes: number | null; current_streak: number | null };

export function GroupsView({ mine, discover, buddies, hasUsername }: { mine: Group[]; discover: Group[]; buddies: Buddy[]; hasUsername: boolean }) {
  const router = useRouter();
  const { run, busy } = useApi();
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [g, setG] = useState({ name: '', description: '', is_public: false, weekly_goal_minutes: 600 });
  const [code, setCode] = useState('');
  const [buddy, setBuddy] = useState('');

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const res = await run<{ data: { id: string } }>('/api/v1/groups', { body: g }, { success: 'Group created' });
    if (res) { setCreateOpen(false); router.push(`/groups/${res.data.id}`); }
  }
  async function join(e: React.FormEvent) {
    e.preventDefault();
    const res = await run<{ group_id: string }>('/api/v1/groups/join', { body: { code } }, { success: 'Joined group' });
    if (res) { setJoinOpen(false); router.push(`/groups/${res.group_id}`); }
  }
  async function addBuddy(e: React.FormEvent) {
    e.preventDefault();
    if (await run('/api/v1/buddies', { body: { username: buddy.replace(/^@/, '') } }, { success: 'Buddy request sent' })) setBuddy('');
  }

  return (
    <div>
      <PageHeader title="Study Groups" description="Study with friends, share goals and keep each other accountable."
        actions={<><Button variant="outline" onClick={() => setJoinOpen(true)}><LogIn className="size-4" /> Join with code</Button><Button onClick={() => setCreateOpen(true)}><Plus className="size-4" /> Create group</Button></>} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          {mine.length === 0 ? (
            <Card><EmptyState icon={<Users className="size-6" />} title="You're not in any groups yet" description="Create a group for your class or study circle, or join one with an invite code." /></Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {mine.map((x) => (
                <Link key={x.id} href={`/groups/${x.id}`} className="group">
                  <Card className="h-full p-5 transition-colors group-hover:border-line-strong">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-semibold">{x.name}</h2>
                      {x.role === 'owner' && <Badge tone="primary">Owner</Badge>}
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm text-muted">{x.description || 'No description'}</p>
                    <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">{x.is_public ? <Globe className="size-3.5" /> : <Lock className="size-3.5" />}{x.is_public ? 'Public' : 'Private'} · goal {formatMinutes(x.weekly_goal_minutes)}/week</p>
                  </Card>
                </Link>
              ))}
            </div>
          )}
          {discover.length > 0 && (
            <Card>
              <CardHeader title="Discover public groups" icon={<Globe className="size-4" />} />
              <ul className="mt-3 divide-y divide-line">
                {discover.map((x) => (
                  <li key={x.id} className="flex items-center gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1"><p className="font-medium">{x.name}</p><p className="truncate text-sm text-muted">{x.description}</p></div>
                    <Button size="sm" variant="outline" onClick={async () => { if (await run(`/api/v1/groups/${x.id}/join-public`, { body: {} }, { success: `Joined ${x.name}` })) router.push(`/groups/${x.id}`); }}>Join</Button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <Card>
          <CardHeader title="Study buddies" description="See each other's weekly study time and streak." icon={<UserPlus className="size-4" />} />
          <div className="p-5">
            {hasUsername ? (
              <form onSubmit={addBuddy} className="flex gap-2">
                <Input aria-label="Buddy username" value={buddy} onChange={(e) => setBuddy(e.target.value)} placeholder="@username" maxLength={25} />
                <Button type="submit" variant="secondary" loading={busy} disabled={!buddy.trim()}>Add</Button>
              </form>
            ) : (
              <p className="rounded-xl bg-surface-2 p-3 text-sm text-muted">Set a username in your <Link href="/profile" className="font-medium text-primary underline">profile</Link> so friends can find you.</p>
            )}
            <ul className="mt-4 space-y-2">
              {buddies.length === 0 && <li className="text-sm text-muted">No buddies yet.</li>}
              {buddies.map((b) => (
                <li key={b.id} className="flex items-center gap-3 rounded-xl border border-line p-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-2 text-sm font-semibold">{(b.display_name || '?')[0]?.toUpperCase()}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{b.display_name || 'Student'}</p>
                    <p className="text-xs text-muted">{b.status === 'accepted' ? `${formatMinutes(b.weekly_minutes ?? 0)} this week · ${b.current_streak ?? 0}-day streak` : b.direction === 'incoming' ? 'Wants to be your study buddy' : 'Request sent'}</p>
                  </div>
                  {b.status === 'pending' && b.direction === 'incoming' && <Button size="icon" variant="secondary" aria-label="Accept" onClick={() => run(`/api/v1/buddies/${b.id}`, { method: 'PATCH', body: {} }, { success: 'Buddy added' })}><Check className="size-4" /></Button>}
                  <Button size="icon" variant="ghost" aria-label={b.status === 'accepted' ? 'Remove buddy' : 'Cancel request'} onClick={() => confirm('Remove this buddy?') && run(`/api/v1/buddies/${b.id}`, { method: 'DELETE' }, { success: 'Removed' })}><X className="size-4" /></Button>
                </li>
              ))}
            </ul>
          </div>
        </Card>
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create a study group" footer={<><Button variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button><Button type="submit" form="group-form" loading={busy} disabled={g.name.trim().length < 2}>Create</Button></>}>
        <form id="group-form" onSubmit={create} className="space-y-4">
          <Field label="Name" htmlFor="g-name"><Input id="g-name" value={g.name} onChange={(e) => setG({ ...g, name: e.target.value })} maxLength={60} autoFocus /></Field>
          <Field label="Description" htmlFor="g-desc"><Textarea id="g-desc" value={g.description} onChange={(e) => setG({ ...g, description: e.target.value })} maxLength={500} className="min-h-20" /></Field>
          <Field label="Weekly goal (minutes per member)" htmlFor="g-goal"><Input id="g-goal" type="number" min={30} max={10000} step={30} value={g.weekly_goal_minutes} onChange={(e) => setG({ ...g, weekly_goal_minutes: Number(e.target.value) || 600 })} /></Field>
          <Switch checked={g.is_public} onChange={(v) => setG({ ...g, is_public: v })} label="Public group" description="Anyone signed in can find and join it. Private groups need the invite code." />
        </form>
      </Modal>
      <Modal open={joinOpen} onClose={() => setJoinOpen(false)} title="Join a group" footer={<><Button variant="ghost" onClick={() => setJoinOpen(false)}>Cancel</Button><Button type="submit" form="join-form" loading={busy} disabled={code.trim().length < 8}>Join</Button></>}>
        <form id="join-form" onSubmit={join}><Field label="Invite code" htmlFor="j-code" hint="Ask the group owner for the code."><Input id="j-code" value={code} onChange={(e) => setCode(e.target.value.toLowerCase().replace(/[^a-z0-9]/g, ''))} maxLength={16} autoFocus className="font-mono tracking-wider" /></Field></form>
      </Modal>
    </div>
  );
}
