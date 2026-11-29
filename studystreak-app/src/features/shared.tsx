'use client';
import { useCallback, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Trash2 } from 'lucide-react';
import { api, ApiClientError } from '@/lib/client/api';
import { useToast } from '@/components/app/toast';
import { Button, ColorPicker, Field, Input, Modal, Select } from '@/components/ui';
import { SUBJECT_COLORS } from '@/lib/cn';

export type Subject = { id: string; name: string; color: string };

/** Runs an API call, shows a toast, refreshes server data. Returns the result or null on error. */
export function useApi() {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();
  const run = useCallback(
    async <T,>(path: string, init: { method?: string; body?: unknown } = {}, opts: { success?: string; refresh?: boolean } = {}): Promise<T | null> => {
      setBusy(true);
      try {
        const res = await api<T>(path, init);
        if (opts.success) toast(opts.success);
        if (opts.refresh !== false) startTransition(() => router.refresh());
        return res;
      } catch (err) {
        const msg = err instanceof ApiClientError && err.details?.length ? `${err.message}: ${err.details[0]!.message}` : err instanceof Error ? err.message : 'Something went wrong';
        toast(msg, 'error');
        return null;
      } finally {
        setBusy(false);
      }
    },
    [router, toast],
  );
  return { run, busy };
}

export function SubjectSelect({ subjects, value, onChange, id, allowNone = true }: { subjects: Subject[]; value: string | null; onChange: (id: string | null) => void; id?: string; allowNone?: boolean }) {
  return (
    <Select id={id} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
      {allowNone && <option value="">No subject</option>}
      {subjects.map((s) => (
        <option key={s.id} value={s.id}>{s.name}</option>
      ))}
    </Select>
  );
}

export function SubjectDot({ color, className = 'size-2.5' }: { color?: string | null; className?: string }) {
  return <span className={`inline-block shrink-0 rounded-full ${className}`} style={{ background: color ?? '#94a3b8' }} aria-hidden />;
}

export function SubjectManager({ subjects, open, onClose }: { subjects: Subject[]; open: boolean; onClose: () => void }) {
  const { run, busy } = useApi();
  const [name, setName] = useState('');
  const [color, setColor] = useState(SUBJECT_COLORS[subjects.length % SUBJECT_COLORS.length]!);
  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const ok = await run('/api/v1/subjects', { body: { name, color } }, { success: 'Subject added' });
    if (ok) {
      setName('');
      setColor(SUBJECT_COLORS[(subjects.length + 1) % SUBJECT_COLORS.length]!);
    }
  }
  return (
    <Modal open={open} onClose={onClose} title="Subjects" description="Subjects colour-code your tasks, sessions, notes and analytics.">
      <form onSubmit={add} className="space-y-3">
        <Field label="New subject" htmlFor="subject-name">
          <div className="flex gap-2">
            <Input id="subject-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Chemistry" maxLength={60} />
            <Button type="submit" loading={busy} disabled={!name.trim()}><Plus className="size-4" /> Add</Button>
          </div>
        </Field>
        <ColorPicker value={color} onChange={setColor} />
      </form>
      <ul className="mt-5 divide-y divide-line rounded-xl border border-line">
        {subjects.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted">No subjects yet.</li>}
        {subjects.map((s) => (
          <li key={s.id} className="flex items-center gap-3 px-4 py-2.5">
            <SubjectDot color={s.color} className="size-3" />
            <span className="flex-1 text-sm font-medium">{s.name}</span>
            <button
              className="rounded-lg p-1.5 text-subtle hover:bg-danger-soft hover:text-danger"
              aria-label={`Delete ${s.name}`}
              onClick={() => confirm(`Delete "${s.name}"? Items using it will keep their data but lose the subject.`) && run(`/api/v1/subjects/${s.id}`, { method: 'DELETE' }, { success: 'Subject deleted' })}
            >
              <Trash2 className="size-4" />
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

export function DeleteButton({ onConfirm, label, message }: { onConfirm: () => void; label: string; message: string }) {
  return (
    <button type="button" className="rounded-lg p-1.5 text-subtle hover:bg-danger-soft hover:text-danger" aria-label={label} onClick={() => confirm(message) && onConfirm()}>
      <Trash2 className="size-4" />
    </button>
  );
}
