'use client';
import { DownloadLink } from '@/components/app/download-link';
import { useActionState, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download, FileJson, KeyRound, Monitor, Moon, ShieldAlert, Sun } from 'lucide-react';
import { Button, Card, CardHeader, Field, Input, Modal, PageHeader, Select, Switch } from '@/components/ui';
import { useTheme, type ThemePref } from '@/components/app/theme';
import { cn } from '@/lib/cn';
import { api } from '@/lib/client/api';
import { useToast } from '@/components/app/toast';
import { useApi } from '../shared';
import { changePassword } from './actions';

type Prefs = { daily_goal_minutes: number; focus_minutes: number; short_break_minutes: number; long_break_minutes: number; daily_focus_target: number; timezone: string; is_public: boolean; show_on_leaderboard: boolean; username: string | null };

export function Settings({ prefs, email }: { prefs: Prefs; email: string }) {
  const router = useRouter();
  const toast = useToast();
  const { run, busy } = useApi();
  const { run: runQuiet } = useApi();
  const { theme, setTheme } = useTheme();
  const [p, setP] = useState(prefs);
  const [pw, pwAction, pwPending] = useActionState(changePassword, {});
  const [delOpen, setDelOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const zones = useMemo(() => {
    let list: string[] = [];
    try {
      list = (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf('timeZone');
    } catch {
      /* older browsers */
    }
    // Browsers list canonical names (e.g. Asia/Calcutta); always offer the saved zone so it is never silently changed.
    return list.includes(prefs.timezone) ? list : [prefs.timezone, ...list];
  }, [prefs.timezone]);
  const num = (k: keyof Prefs, min: number, max: number) => (e: React.ChangeEvent<HTMLInputElement>) => setP({ ...p, [k]: Math.max(min, Math.min(max, Number(e.target.value) || min)) });

  async function saveStudy(e: React.FormEvent) {
    e.preventDefault();
    await run('/api/v1/profile', { method: 'PATCH', body: { daily_goal_minutes: p.daily_goal_minutes, focus_minutes: p.focus_minutes, short_break_minutes: p.short_break_minutes, long_break_minutes: p.long_break_minutes, daily_focus_target: p.daily_focus_target, timezone: p.timezone } }, { success: 'Study settings saved' });
  }
  async function savePrivacy(patch: Partial<Prefs>) {
    if (patch.is_public && !prefs.username) return toast('Set a username on your profile first, so your public page has an address.', 'error');
    setP({ ...p, ...patch });
    await runQuiet('/api/v1/profile', { method: 'PATCH', body: patch }, { success: 'Privacy updated' });
  }
  function chooseTheme(t: ThemePref) {
    setTheme(t);
    runQuiet('/api/v1/profile', { method: 'PATCH', body: { theme: t } }, { refresh: false });
  }
  async function deleteAccount() {
    try {
      await api('/api/v1/account', { method: 'DELETE', body: { confirm: 'DELETE' } });
      localStorage.clear();
      router.replace('/?deleted=1');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not delete account', 'error');
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Settings" />
      <Card>
        <CardHeader title="Study preferences" description="Goals and timer defaults" />
        <form onSubmit={saveStudy} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Daily study goal (minutes)" htmlFor="s-goal"><Input id="s-goal" type="number" min={10} max={960} step={10} value={p.daily_goal_minutes} onChange={num('daily_goal_minutes', 10, 960)} /></Field>
          <Field label="Daily focus sessions target" htmlFor="s-target"><Input id="s-target" type="number" min={1} max={20} value={p.daily_focus_target} onChange={num('daily_focus_target', 1, 20)} /></Field>
          <Field label="Time zone" htmlFor="s-tz" hint="Used for streaks, daily goals and reminders.">
            <Select id="s-tz" value={p.timezone} onChange={(e) => setP({ ...p, timezone: e.target.value })}>{zones.map((z) => <option key={z} value={z}>{z}</option>)}</Select>
          </Field>
          <Field label="Focus length (minutes)" htmlFor="s-focus"><Input id="s-focus" type="number" min={5} max={120} value={p.focus_minutes} onChange={num('focus_minutes', 5, 120)} /></Field>
          <Field label="Short break" htmlFor="s-short"><Input id="s-short" type="number" min={1} max={30} value={p.short_break_minutes} onChange={num('short_break_minutes', 1, 30)} /></Field>
          <Field label="Long break" htmlFor="s-long"><Input id="s-long" type="number" min={5} max={60} value={p.long_break_minutes} onChange={num('long_break_minutes', 5, 60)} /></Field>
          <div className="sm:col-span-2 lg:col-span-3"><Button type="submit" loading={busy}>Save study settings</Button></div>
        </form>
      </Card>

      <Card>
        <CardHeader title="Appearance" />
        <div className="grid grid-cols-3 gap-3 p-5 sm:max-w-md" role="radiogroup" aria-label="Theme">
          {([['light', Sun, 'Light'], ['dark', Moon, 'Dark'], ['system', Monitor, 'System']] as const).map(([t, Icon, label]) => (
            <button key={t} role="radio" aria-checked={theme === t} onClick={() => chooseTheme(t)} className={cn('flex flex-col items-center gap-2 rounded-xl border p-4 text-sm font-medium', theme === t ? 'border-primary bg-primary-soft text-primary' : 'border-line hover:bg-surface-2')}>
              <Icon className="size-5" />{label}
            </button>
          ))}
        </div>
      </Card>

      <Card>
        <CardHeader title="Privacy" description="You decide what other students can see." />
        <div className="space-y-5 p-5">
          <Switch checked={p.show_on_leaderboard} onChange={(v) => savePrivacy({ show_on_leaderboard: v })} label="Show me on leaderboards" description="Your display name, level, streak and XP appear on the global leaderboard. Group members always see each other within their groups." />
          <Switch checked={p.is_public} onChange={(v) => savePrivacy({ is_public: v })} label="Public profile" description={prefs.username ? `Anyone with the link can see your name, bio, level, streak, study hours and achievements at /u/${prefs.username}. Notes, tasks and sessions are never shared.` : 'Requires a username (set it on your Profile).'} />
        </div>
      </Card>

      <Card>
        <CardHeader title="Your data" description="Download everything StudyStreak stores about your studying." />
        <div className="flex flex-wrap gap-2 p-5">
          <DownloadLink href="/api/v1/export?format=csv&dataset=sessions"><Download className="size-4" /> Sessions (CSV)</DownloadLink>
          <DownloadLink href="/api/v1/export?format=csv&dataset=tasks"><Download className="size-4" /> Tasks (CSV)</DownloadLink>
          <DownloadLink href="/api/v1/export?format=csv&dataset=habits"><Download className="size-4" /> Habits (CSV)</DownloadLink>
          <DownloadLink href="/api/v1/export?format=json"><FileJson className="size-4" /> Full backup (JSON)</DownloadLink>
        </div>
      </Card>

      <Card>
        <CardHeader title="Password" description={`Signed in as ${email}`} icon={<KeyRound className="size-4" />} />
        <form action={pwAction} className="grid gap-4 p-5 sm:grid-cols-3">
          <Field label="Current password" htmlFor="pw-current"><Input id="pw-current" name="current" type="password" autoComplete="current-password" required /></Field>
          <Field label="New password" htmlFor="pw-next" hint="8+ characters with a letter and a number"><Input id="pw-next" name="next" type="password" autoComplete="new-password" required /></Field>
          <Field label="Confirm new password" htmlFor="pw-confirm"><Input id="pw-confirm" name="confirm" type="password" autoComplete="new-password" required /></Field>
          <div className="flex items-center gap-3 sm:col-span-3">
            <Button type="submit" loading={pwPending}>Change password</Button>
            {pw.error && <p className="text-sm text-danger" role="alert">{pw.error}</p>}
            {pw.success && <p className="text-sm text-accent" role="status">{pw.success}</p>}
          </div>
        </form>
      </Card>

      <Card className="border-danger/40">
        <CardHeader title="Delete account" description="Permanently deletes your account and all of your data. This cannot be undone." icon={<ShieldAlert className="size-4" />} />
        <div className="p-5"><Button variant="danger" onClick={() => setDelOpen(true)}>Delete my account</Button></div>
      </Card>
      <Modal open={delOpen} onClose={() => setDelOpen(false)} title="Delete your account?" description="Your tasks, sessions, notes, flashcards, habits, groups you own and achievements will be permanently deleted. Download a backup first if you want to keep anything."
        footer={<><Button variant="ghost" onClick={() => setDelOpen(false)}>Cancel</Button><Button variant="danger" disabled={confirmText !== 'DELETE'} onClick={deleteAccount}>Delete forever</Button></>}>
        <Field label='Type "DELETE" to confirm' htmlFor="del-confirm"><Input id="del-confirm" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoComplete="off" /></Field>
      </Modal>
    </div>
  );
}
