'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpenCheck, ExternalLink, FileUp, Link2, ListChecks, NotebookPen, Pin, PinOff, Plus, Save, Search, Sparkles, X } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Field, Input, PageHeader, Select, Textarea } from '@/components/ui';
import { cn } from '@/lib/cn';
import { api } from '@/lib/client/api';
import { useToast } from '@/components/app/toast';
import type { AssistantResponse } from '@/lib/ai/types';
import { DeleteButton, SubjectDot, SubjectSelect, useApi, type Subject } from '../shared';
import { useFmt } from '@/lib/client/time';
import { NoteAiModal } from './ai-results';

export type Note = { id: string; title: string; content: string; subject_id: string | null; resources: { label: string; url: string }[]; review_at: string | null; pinned: boolean; updated_at: string };

const blank = { title: '', content: '', subject_id: null as string | null, resources: [] as { label: string; url: string }[], review_at: null as string | null, pinned: false };

export function NotesWorkspace({ notes, subjects }: { notes: Note[]; subjects: Subject[] }) {
  const { run, busy } = useApi();
  const toast = useToast();
  const [selected, setSelected] = useState<string | 'new' | null>(notes[0]?.id ?? null);
  const [draft, setDraft] = useState(blank);
  const [dirty, setDirty] = useState(false);
  const [q, setQ] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [link, setLink] = useState({ label: '', url: '' });
  const [aiRes, setAiRes] = useState<AssistantResponse | null>(null);
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const fmt = useFmt();
  const today = fmt.today();

  const current = notes.find((n) => n.id === selected) ?? null;
  // Load the selected note into the editor whenever the selection (or its saved version) changes.
  const editorKey = `${selected}|${current?.updated_at ?? ''}`;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  if (editorKey !== loadedKey) {
    setLoadedKey(editorKey);
    if (selected === 'new') setDraft(blank);
    else if (current) setDraft({ title: current.title, content: current.content, subject_id: current.subject_id, resources: current.resources ?? [], review_at: current.review_at, pinned: current.pinned });
    setDirty(false);
  }

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return notes
      .filter((n) => !subjectFilter || n.subject_id === subjectFilter)
      .filter((n) => !needle || n.title.toLowerCase().includes(needle) || n.content.toLowerCase().includes(needle))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updated_at.localeCompare(a.updated_at));
  }, [notes, q, subjectFilter]);

  const update = (patch: Partial<typeof draft>) => { setDraft((d) => ({ ...d, ...patch })); setDirty(true); };

  async function save() {
    if (!draft.title.trim()) return toast('Give the note a title', 'error');
    if (selected === 'new' || !selected) {
      const res = await run<{ data: Note }>('/api/v1/notes', { body: draft }, { success: 'Note created' });
      if (res) { setSelected(res.data.id); setDirty(false); }
    } else {
      const res = await run(`/api/v1/notes/${selected}`, { method: 'PATCH', body: draft }, { success: 'Saved' });
      if (res) setDirty(false);
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); if (selected) save(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function addLink(e: React.FormEvent) {
    e.preventDefault();
    let url = link.url.trim();
    if (url && !/^https?:\/\//i.test(url)) url = `https://${url}`;
    try {
      const u = new URL(url);
      if (!['http:', 'https:'].includes(u.protocol)) throw new Error();
    } catch {
      return toast('Enter a valid web link', 'error');
    }
    update({ resources: [...draft.resources, { label: link.label.trim() || new URL(url).hostname, url }].slice(0, 30) });
    setLink({ label: '', url: '' });
  }

  async function ai(action: 'summarize' | 'questions') {
    if (draft.content.trim().length < 40) return toast('Write a bit more in this note first (a few sentences).', 'error');
    setAiBusy(action);
    try {
      const body = action === 'summarize' ? { action, text: draft.content.slice(0, 60000) } : { action, text: draft.content.slice(0, 30000), count: 8 };
      setAiRes(await api<AssistantResponse>('/api/v1/ai', { body }));
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed', 'error');
    } finally {
      setAiBusy(null);
    }
  }

  async function importFile(file: File) {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch('/api/v1/ai/extract', { method: 'POST', body: form });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return toast(data.error ?? 'Upload failed', 'error');
    setSelected('new');
    setTimeout(() => { setDraft({ ...blank, title: data.name.replace(/\.[^.]+$/, '').slice(0, 160), content: data.text }); setDirty(true); }, 0);
    toast(data.truncated ? 'Imported (long file was truncated) — review and save' : 'Imported — review and save');
  }

  const editing = selected !== null;

  return (
    <div>
      <PageHeader title="Notes" description="Subject-wise notes, resources and revision reminders."
        actions={<>
          <input ref={fileRef} type="file" accept=".txt,.md,.markdown,.csv,text/plain,text/markdown" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ''; }} />
          <Button variant="outline" onClick={() => fileRef.current?.click()}><FileUp className="size-4" /> Import .txt/.md</Button>
          <Button onClick={() => setSelected('new')}><Plus className="size-4" /> New note</Button>
        </>} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_1fr]">
        <Card className={cn('flex flex-col overflow-hidden', editing && 'hidden lg:flex')}>
          <div className="space-y-2 border-b border-line p-3">
            <div className="relative"><Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" /><Input aria-label="Search notes" placeholder="Search notes" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" /></div>
            <Select aria-label="Filter by subject" value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)}><option value="">All subjects</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
          </div>
          <ul className="max-h-[65vh] flex-1 divide-y divide-line overflow-y-auto">
            {list.length === 0 && <li className="p-6 text-center text-sm text-muted">{notes.length ? 'No notes match.' : 'No notes yet.'}</li>}
            {list.map((n) => {
              const due = n.review_at && n.review_at <= today;
              return (
                <li key={n.id}>
                  <button onClick={() => setSelected(n.id)} className={cn('block w-full px-4 py-3 text-left hover:bg-surface-2', selected === n.id && 'bg-primary-soft/50')} aria-current={selected === n.id}>
                    <div className="flex items-center gap-2">
                      {n.pinned && <Pin className="size-3 shrink-0 text-primary" />}
                      <span className="truncate text-sm font-medium">{n.title}</span>
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-xs text-muted">
                      {n.subject_id && <span className="flex items-center gap-1"><SubjectDot color={subjectMap.get(n.subject_id)?.color} className="size-2" />{subjectMap.get(n.subject_id)?.name}</span>}
                      <span>{fmt.date(n.updated_at)}</span>
                      {due && <Badge tone="warning" className="py-0">Revise</Badge>}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>

        {!editing ? (
          <Card><EmptyState icon={<NotebookPen className="size-6" />} title="Start your first note" description="Capture lecture notes, formulas and reading links. Then turn them into flashcards in one click." action={<Button onClick={() => setSelected('new')}><Plus className="size-4" /> New note</Button>} /></Card>
        ) : (
          <Card className="flex flex-col">
            <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
              <Button size="sm" variant="ghost" className="lg:hidden" onClick={() => setSelected(null)}>← Notes</Button>
              <div className="ml-auto flex flex-wrap items-center gap-2">
                <Button size="sm" variant="outline" onClick={() => ai('summarize')} loading={aiBusy === 'summarize'}><Sparkles className="size-4" /> Summarise</Button>
                <Button size="sm" variant="outline" onClick={() => ai('questions')} loading={aiBusy === 'questions'}><ListChecks className="size-4" /> Practice questions</Button>
                <Button size="sm" variant="ghost" onClick={() => update({ pinned: !draft.pinned })} aria-pressed={draft.pinned} aria-label={draft.pinned ? 'Unpin' : 'Pin'}>{draft.pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}</Button>
                {selected !== 'new' && current && <DeleteButton label="Delete note" message={`Delete "${current.title}"?`} onConfirm={async () => { if (await run(`/api/v1/notes/${current.id}`, { method: 'DELETE' }, { success: 'Note deleted' })) setSelected(null); }} />}
                <Button size="sm" onClick={save} loading={busy} disabled={!dirty}><Save className="size-4" /> {dirty ? 'Save' : 'Saved'}</Button>
              </div>
            </div>
            <div className="space-y-4 p-4 sm:p-5">
              <Input aria-label="Title" value={draft.title} onChange={(e) => update({ title: e.target.value })} placeholder="Note title" maxLength={160} className="h-12 border-transparent px-0 font-display text-2xl font-semibold focus:ring-0" />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Subject" htmlFor="n-sub"><SubjectSelect id="n-sub" subjects={subjects} value={draft.subject_id} onChange={(v) => update({ subject_id: v })} /></Field>
                <Field label="Revision reminder" htmlFor="n-review">
                  <div className="flex gap-2">
                    <Input id="n-review" type="date" value={draft.review_at ?? ''} onChange={(e) => update({ review_at: e.target.value || null })} />
                    {draft.review_at && <Button size="icon" variant="ghost" aria-label="Clear reminder" onClick={() => update({ review_at: null })}><X className="size-4" /></Button>}
                  </div>
                </Field>
              </div>
              <div className="flex flex-wrap gap-1.5 text-xs">
                <span className="self-center text-muted"><BookOpenCheck className="mr-1 inline size-3.5" />Revise in:</span>
                {[[1, 'Tomorrow'], [3, '3 days'], [7, '1 week'], [14, '2 weeks'], [30, '1 month']].map(([n, l]) => (
                  <button key={n as number} onClick={() => update({ review_at: fmt.plusDays(n as number) })} className="rounded-full border border-line px-2.5 py-1 hover:bg-surface-2">{l}</button>
                ))}
              </div>
              <Textarea aria-label="Note content" value={draft.content} onChange={(e) => update({ content: e.target.value })} maxLength={100000} placeholder="Write or paste your notes here…" className="min-h-[340px] font-[450]" />
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-sm font-medium"><Link2 className="size-4" /> Resources</p>
                <ul className="space-y-1.5">
                  {draft.resources.map((r, i) => (
                    <li key={`${r.url}-${i}`} className="flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm">
                      <a href={r.url} target="_blank" rel="noopener noreferrer nofollow" className="flex min-w-0 flex-1 items-center gap-1.5 truncate text-primary hover:underline">{r.label}<ExternalLink className="size-3 shrink-0" /></a>
                      <button onClick={() => update({ resources: draft.resources.filter((_, j) => j !== i) })} className="text-subtle hover:text-danger" aria-label={`Remove ${r.label}`}><X className="size-4" /></button>
                    </li>
                  ))}
                </ul>
                <form onSubmit={addLink} className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <Input aria-label="Link label" placeholder="Label (optional)" value={link.label} onChange={(e) => setLink({ ...link, label: e.target.value })} maxLength={100} className="sm:w-48" />
                  <Input aria-label="Link URL" placeholder="https://…" value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value })} maxLength={2000} />
                  <Button type="submit" variant="secondary" disabled={!link.url.trim()}>Add link</Button>
                </form>
              </div>
            </div>
          </Card>
        )}
      </div>
      <NoteAiModal res={aiRes} onClose={() => setAiRes(null)} deck={draft.title || 'Notes'} noteId={selected !== 'new' ? selected : null} subjectId={draft.subject_id} />
    </div>
  );
}
