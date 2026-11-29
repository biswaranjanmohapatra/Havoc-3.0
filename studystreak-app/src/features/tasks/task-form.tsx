'use client';
import { useState } from 'react';
import { Button, Field, Input, Modal, Select, Textarea } from '@/components/ui';
import { SubjectSelect, useApi, type Subject } from '../shared';
import { useFmt } from '@/lib/client/time';

export type Task = {
  id: string;
  title: string;
  description: string;
  subject_id: string | null;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'todo' | 'in_progress' | 'done';
  due_at: string | null;
  estimated_minutes: number | null;
  recurrence: 'none' | 'daily' | 'weekly';
  completed_at: string | null;
  created_at: string;
};

export function TaskFormModal({ open, onClose, subjects, task, defaultDue }: { open: boolean; onClose: () => void; subjects: Subject[]; task?: Task | null; defaultDue?: string }) {
  const { run, busy } = useApi();
  const fmt = useFmt();
  const [form, setForm] = useState({ title: '', description: '', subject_id: null as string | null, priority: 'medium', status: 'todo', due: '', estimated: '', recurrence: 'none' });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const formKey = open ? `${task?.id ?? 'new'}|${defaultDue ?? ''}` : null;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  if (formKey !== loadedKey) {
    setLoadedKey(formKey);
    setErrors({});
    setForm({
      title: task?.title ?? '',
      description: task?.description ?? '',
      subject_id: task?.subject_id ?? null,
      priority: task?.priority ?? 'medium',
      status: task?.status ?? 'todo',
      due: task ? fmt.toInput(task.due_at) : defaultDue ?? '',
      estimated: task?.estimated_minutes ? String(task.estimated_minutes) : '',
      recurrence: task?.recurrence ?? 'none',
    });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.title.trim()) errs.title = 'Give the task a title';
    const est = form.estimated ? Number(form.estimated) : null;
    if (est !== null && (!Number.isInteger(est) || est < 5 || est > 1440)) errs.estimated = 'Between 5 and 1440 minutes';
    if (form.recurrence !== 'none' && !form.due) errs.due = 'Recurring tasks need a due date';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const body = {
      title: form.title,
      description: form.description,
      subject_id: form.subject_id,
      priority: form.priority,
      status: form.status,
      due_at: form.due ? fmt.fromInput(form.due) : null,
      estimated_minutes: est,
      recurrence: form.recurrence,
    };
    const ok = task
      ? await run(`/api/v1/tasks/${task.id}`, { method: 'PATCH', body }, { success: 'Task updated' })
      : await run('/api/v1/tasks', { body }, { success: 'Task added' });
    if (ok) onClose();
  }

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={task ? 'Edit task' : 'New task'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="task-form" loading={busy}>{task ? 'Save changes' : 'Add task'}</Button>
        </>
      }
    >
      <form id="task-form" onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Title" htmlFor="t-title" error={errors.title}>
          <Input id="t-title" value={form.title} onChange={set('title')} maxLength={200} autoFocus placeholder="e.g. Finish chapter 4 problems" aria-invalid={!!errors.title} />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Subject" htmlFor="t-subject">
            <SubjectSelect id="t-subject" subjects={subjects} value={form.subject_id} onChange={(v) => setForm((f) => ({ ...f, subject_id: v }))} />
          </Field>
          <Field label="Priority" htmlFor="t-priority">
            <Select id="t-priority" value={form.priority} onChange={set('priority')}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </Select>
          </Field>
          <Field label="Due" htmlFor="t-due" error={errors.due}>
            <Input id="t-due" type="datetime-local" value={form.due} onChange={set('due')} aria-invalid={!!errors.due} />
          </Field>
          <Field label="Estimated minutes" htmlFor="t-est" error={errors.estimated}>
            <Input id="t-est" type="number" min={5} max={1440} step={5} value={form.estimated} onChange={set('estimated')} placeholder="30" aria-invalid={!!errors.estimated} />
          </Field>
          <Field label="Repeat" htmlFor="t-rec" hint="When completed, the next one is created automatically.">
            <Select id="t-rec" value={form.recurrence} onChange={set('recurrence')}>
              <option value="none">Does not repeat</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
            </Select>
          </Field>
          <Field label="Status" htmlFor="t-status">
            <Select id="t-status" value={form.status} onChange={set('status')}>
              <option value="todo">To do</option>
              <option value="in_progress">In progress</option>
              <option value="done">Done</option>
            </Select>
          </Field>
        </div>
        <Field label="Notes" htmlFor="t-desc">
          <Textarea id="t-desc" value={form.description} onChange={set('description')} maxLength={5000} placeholder="Optional details, links, page numbers…" />
        </Field>
      </form>
    </Modal>
  );
}
