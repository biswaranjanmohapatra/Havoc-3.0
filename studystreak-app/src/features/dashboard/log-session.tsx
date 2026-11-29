'use client';
import { useState } from 'react';
import { Clock } from 'lucide-react';
import { Button, Field, Input, Modal, Textarea } from '@/components/ui';
import { SubjectSelect, useApi, type Subject } from '../shared';
import { useFmt } from '@/lib/client/time';

export function LogSessionButton({ subjects, variant = 'outline' }: { subjects: Subject[]; variant?: 'outline' | 'secondary' }) {
  const [open, setOpen] = useState(false);
  const { run, busy } = useApi();
  const fmt = useFmt();
  const [minutes, setMinutes] = useState('45');
  const [start, setStart] = useState('');
  const [subject, setSubject] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  function openModal() {
    setStart(fmt.toInput(new Date(Date.now() - 45 * 60_000).toISOString()));
    setError('');
    setOpen(true);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const m = Number(minutes);
    if (!Number.isInteger(m) || m < 1 || m > 240) return setError('Enter 1–240 minutes (split longer sessions).');
    if (!start || Date.parse(fmt.fromInput(start)) > Date.now()) return setError('Sessions cannot start in the future.');
    const ok = await run('/api/v1/sessions', { body: { duration_minutes: m, started_at: fmt.fromInput(start), kind: 'manual', subject_id: subject, notes } }, { success: `Logged ${m} minutes` });
    if (ok) setOpen(false);
  }

  return (
    <>
      <Button variant={variant} onClick={openModal}><Clock className="size-4" /> Log study time</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Log study time" description="Add time you studied away from the focus timer."
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" form="log-form" loading={busy}>Save</Button></>}>
        <form id="log-form" onSubmit={submit} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Minutes" htmlFor="ls-min"><Input id="ls-min" type="number" min={1} max={240} value={minutes} onChange={(e) => setMinutes(e.target.value)} /></Field>
            <Field label="Started" htmlFor="ls-start"><Input id="ls-start" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
          </div>
          <Field label="Subject" htmlFor="ls-sub"><SubjectSelect id="ls-sub" subjects={subjects} value={subject} onChange={setSubject} /></Field>
          <Field label="What did you work on?" htmlFor="ls-notes"><Textarea id="ls-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} className="min-h-16" /></Field>
          {error && <p className="text-sm text-danger" role="alert">{error}</p>}
        </form>
      </Modal>
    </>
  );
}
