'use client';
import { useState } from 'react';
import { Button, Field, Input, Textarea } from '@/components/ui';
import { useApi } from '../shared';

export function ProfileForm({ profile }: { profile: { display_name: string; username: string | null; bio: string; school: string } }) {
  const { run, busy } = useApi();
  const [f, setF] = useState({ display_name: profile.display_name, username: profile.username ?? '', bio: profile.bio, school: profile.school });
  const [err, setErr] = useState('');
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    if (f.username && !/^[a-z0-9_]{3,24}$/.test(f.username)) return setErr('Usernames are 3–24 lowercase letters, numbers or underscores.');
    await run('/api/v1/profile', { method: 'PATCH', body: { ...f, username: f.username || null } }, { success: 'Profile saved' });
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Display name" htmlFor="p-name"><Input id="p-name" value={f.display_name} onChange={(e) => setF({ ...f, display_name: e.target.value })} maxLength={60} /></Field>
        <Field label="Username" htmlFor="p-user" error={err} hint="Lets friends add you as a study buddy."><Input id="p-user" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value.toLowerCase() })} maxLength={24} placeholder="e.g. asha_studies" /></Field>
      </div>
      <Field label="School / university" htmlFor="p-school"><Input id="p-school" value={f.school} onChange={(e) => setF({ ...f, school: e.target.value })} maxLength={100} /></Field>
      <Field label="Bio" htmlFor="p-bio"><Textarea id="p-bio" value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} maxLength={280} className="min-h-20" placeholder="What are you studying for?" /></Field>
      <Button type="submit" loading={busy}>Save profile</Button>
    </form>
  );
}
