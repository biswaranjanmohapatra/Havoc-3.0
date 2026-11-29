'use client';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui';
import { MinutesBars } from '@/components/charts';
import { TaskFormModal } from '../tasks/task-form';
import type { Subject } from '../shared';

export function WeeklyChart({ data }: { data: { label: string; minutes: number }[] }) {
  return <MinutesBars data={data} height={220} ariaLabel="Minutes studied on each of the last 7 days" />;
}

export function QuickAddTask({ subjects }: { subjects: Subject[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}><Plus className="size-4" /> Add task</Button>
      <TaskFormModal open={open} onClose={() => setOpen(false)} subjects={subjects} />
    </>
  );
}
