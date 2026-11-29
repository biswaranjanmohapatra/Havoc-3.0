'use client';
import { useState } from 'react';
import { Info, Layers, Sparkles } from 'lucide-react';
import { Badge, Button, Modal } from '@/components/ui';
import type { AssistantResponse } from '@/lib/ai/types';
import { useApi } from '../shared';

export function SourceBadge({ res }: { res: AssistantResponse }) {
  return res.source === 'ai' ? <Badge tone="primary"><Sparkles className="size-3" /> AI generated</Badge> : <Badge><Info className="size-3" /> Built-in generator</Badge>;
}

/** Shows questions/summary results and lets the user save questions as flashcards. */
export function NoteAiModal({ res, onClose, deck, noteId, subjectId }: { res: AssistantResponse | null; onClose: () => void; deck: string; noteId?: string | null; subjectId?: string | null }) {
  const { run, busy } = useApi();
  const [saved, setSaved] = useState(false);
  if (!res) return null;
  const r = res.result;
  async function saveCards() {
    if (r.action !== 'questions') return;
    const cards = r.data.questions.filter((q) => q.answer.trim()).slice(0, 100).map((q) => ({ front: q.question.slice(0, 1000), back: q.answer.slice(0, 2000), deck: deck.slice(0, 60) || 'General', note_id: noteId ?? null, subject_id: subjectId ?? null }));
    const ok = await run('/api/v1/flashcards/bulk', { body: { cards } }, { success: `Saved ${cards.length} flashcards` });
    if (ok) setSaved(true);
  }
  return (
    <Modal open onClose={() => { setSaved(false); onClose(); }} wide title={r.action === 'questions' ? 'Practice questions' : 'Summary'}
      footer={r.action === 'questions' ? <Button onClick={saveCards} loading={busy} disabled={saved}><Layers className="size-4" /> {saved ? 'Saved' : 'Save as flashcards'}</Button> : undefined}>
      <div className="mb-3 flex flex-wrap items-center gap-2"><SourceBadge res={res} />{res.notice && <span className="text-xs text-muted">{res.notice}</span>}</div>
      {r.action === 'questions' && (
        <ol className="space-y-3">
          {r.data.questions.length === 0 && <li className="text-sm text-muted">Not enough text to generate questions. Add a few full sentences.</li>}
          {r.data.questions.map((q, i) => (
            <li key={i} className="rounded-xl border border-line p-3">
              <p className="text-sm font-medium">{i + 1}. {q.question}</p>
              <details className="mt-1.5 text-sm text-muted"><summary className="cursor-pointer text-xs font-medium text-primary">Show answer</summary><p className="mt-1 whitespace-pre-wrap">{q.answer}</p></details>
            </li>
          ))}
        </ol>
      )}
      {r.action === 'summarize' && (
        <div className="space-y-4 text-sm">
          <ul className="list-disc space-y-1.5 pl-5">{r.data.summary.map((s, i) => <li key={i}>{s}</li>)}</ul>
          {r.data.summary.length === 0 && <p className="text-muted">Not enough text to summarise.</p>}
          {r.data.key_terms.length > 0 && <div className="flex flex-wrap gap-1.5">{r.data.key_terms.map((t) => <Badge key={t}>{t}</Badge>)}</div>}
        </div>
      )}
    </Modal>
  );
}
