'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, Check, GraduationCap, Layers, Pencil, Plus, RotateCw, Search, Trophy, Upload, X } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Field, Input, Modal, PageHeader, ProgressBar, Select, Tabs, Textarea } from '@/components/ui';
import { cn } from '@/lib/cn';
import { api } from '@/lib/client/api';
import { useToast } from '@/components/app/toast';
import { describeInterval, GRADES, review } from '@/lib/domain/srs';
import { DeleteButton, SubjectSelect, useApi, type Subject } from '../shared';
import { useFmt } from '@/lib/client/time';

export type Card_ = { id: string; deck: string; front: string; back: string; subject_id: string | null; note_id: string | null; ease_factor: number; interval_days: number; repetitions: number; due_at: string; review_count: number; correct_count: number };
type View = 'decks' | 'study' | 'quiz' | 'manage';

function shuffle<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

function StudySession({ cards, onExit }: { cards: Card_[]; onExit: () => void }) {
  const toast = useToast();
  const [queue, setQueue] = useState(() => shuffle(cards));
  const [revealed, setRevealed] = useState(false);
  const [stats, setStats] = useState({ reviewed: 0, correct: 0 });
  const [busy, setBusy] = useState(false);
  const card = queue[0];

  const grade = useCallback(async (quality: number) => {
    if (!card || busy) return;
    setBusy(true);
    try {
      await api(`/api/v1/flashcards/${card.id}/review`, { body: { quality } });
      setStats((s) => ({ reviewed: s.reviewed + 1, correct: s.correct + (quality >= 3 ? 1 : 0) }));
      // Lapsed cards come back at the end of this session.
      setQueue((q) => (quality < 3 ? [...q.slice(1), { ...card, repetitions: 0, interval_days: 0 }] : q.slice(1)));
      setRevealed(false);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not save review', 'error');
    } finally {
      setBusy(false);
    }
  }, [card, busy, toast]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select')) return;
      if (e.key === ' ' && !revealed) { e.preventDefault(); setRevealed(true); }
      else if (revealed && ['1', '2', '3', '4'].includes(e.key)) grade(GRADES[Number(e.key) - 1]!.grade);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [revealed, grade]);

  if (!card) {
    return (
      <Card className="mx-auto max-w-xl p-8 text-center">
        <Trophy className="mx-auto size-10 text-primary" />
        <h2 className="mt-4 font-display text-2xl font-semibold">Session complete</h2>
        <p className="mt-1 text-muted">{stats.reviewed} reviews · {stats.reviewed ? Math.round((stats.correct / stats.reviewed) * 100) : 0}% remembered</p>
        <Button className="mt-6" onClick={onExit}>Back to decks</Button>
      </Card>
    );
  }
  const state = { easeFactor: Number(card.ease_factor), intervalDays: card.interval_days, repetitions: card.repetitions };
  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-3 flex items-center justify-between text-sm text-muted">
        <span>{card.deck}</span>
        <span className="tabular">{queue.length} left · {stats.reviewed} done</span>
      </div>
      <ProgressBar value={stats.reviewed} max={stats.reviewed + queue.length} label="Session progress" className="mb-4" />
      <Card className="flex min-h-72 flex-col p-6 sm:p-8">
        <p className="text-xs font-semibold tracking-wider text-subtle uppercase">Question</p>
        <p className="mt-2 text-xl font-medium whitespace-pre-wrap">{card.front}</p>
        {revealed && (
          <div className="mt-6 border-t border-line pt-6 animate-rise">
            <p className="text-xs font-semibold tracking-wider text-subtle uppercase">Answer</p>
            <p className="mt-2 text-lg whitespace-pre-wrap">{card.back}</p>
          </div>
        )}
      </Card>
      {!revealed ? (
        <Button size="lg" className="mt-4 w-full" onClick={() => setRevealed(true)}>Show answer <kbd className="ml-2 rounded bg-white/20 px-1.5 text-xs">space</kbd></Button>
      ) : (
        <div className="mt-4 grid grid-cols-4 gap-2">
          {GRADES.map((g, i) => (
            <Button key={g.grade} variant={g.grade === 1 ? 'danger' : g.grade === 4 ? 'primary' : 'outline'} className="h-auto flex-col py-2.5" onClick={() => grade(g.grade)} disabled={busy}>
              <span>{g.label}</span>
              <span className="text-[11px] font-normal opacity-80">{describeInterval(review(state, g.grade).dueInMinutes)} · {i + 1}</span>
            </Button>
          ))}
        </div>
      )}
      <Button variant="ghost" className="mt-3 w-full" onClick={onExit}>End session</Button>
    </div>
  );
}

function Quiz({ cards, deck, onExit }: { cards: Card_[]; deck: string; onExit: () => void }) {
  const { run } = useApi();
  const [questions] = useState(() =>
    shuffle(cards).slice(0, 10).map((c) => ({ card: c, options: shuffle([c.back, ...shuffle(cards.filter((o) => o.id !== c.id && o.back !== c.back)).slice(0, 3).map((o) => o.back)]) })),
  );
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const q = questions[i];
  const finished = i >= questions.length;

  function next() {
    setPicked(null);
    if (i + 1 === questions.length) {
      run('/api/v1/quiz-attempts', { body: { total: questions.length, correct: score, deck: deck === '__all__' ? null : deck.slice(0, 60) } }, { refresh: false });
    }
    setI((x) => x + 1);
  }

  if (finished) {
    return (
      <Card className="mx-auto max-w-xl p-8 text-center">
        <GraduationCap className="mx-auto size-10 text-primary" />
        <h2 className="mt-4 font-display text-2xl font-semibold">{score}/{questions.length} correct</h2>
        <p className="mt-1 text-muted">{score === questions.length ? 'Perfect score!' : score >= questions.length * 0.7 ? 'Great job — keep reviewing to lock it in.' : 'Review these cards again soon.'}</p>
        <Button className="mt-6" onClick={onExit}>Done</Button>
      </Card>
    );
  }
  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-3 flex justify-between text-sm text-muted"><span>Question {i + 1} of {questions.length}</span><span>Score {score}</span></div>
      <Card className="p-6 sm:p-8"><p className="text-xl font-medium whitespace-pre-wrap">{q!.card.front}</p></Card>
      <div className="mt-4 grid gap-2">
        {q!.options.map((o, k) => {
          const correct = o === q!.card.back;
          return (
            <button key={k} disabled={picked !== null} onClick={() => { setPicked(o); if (correct) setScore((s) => s + 1); }}
              className={cn('rounded-xl border px-4 py-3 text-left text-sm transition-colors', picked === null ? 'border-line bg-surface hover:border-primary' : correct ? 'border-accent bg-accent-soft' : picked === o ? 'border-danger bg-danger-soft' : 'border-line bg-surface opacity-60')}>
              <span className="flex items-start gap-2">{picked !== null && correct && <Check className="mt-0.5 size-4 shrink-0 text-accent" />}{picked === o && !correct && <X className="mt-0.5 size-4 shrink-0 text-danger" />}<span className="line-clamp-4 whitespace-pre-wrap">{o}</span></span>
            </button>
          );
        })}
      </div>
      {picked !== null && <Button className="mt-4 w-full" onClick={next}>{i + 1 === questions.length ? 'See results' : 'Next question'}</Button>}
    </div>
  );
}

function CardForm({ open, onClose, card, subjects, decks }: { open: boolean; onClose: () => void; card: Card_ | null; subjects: Subject[]; decks: string[] }) {
  const { run, busy } = useApi();
  const [f, setF] = useState({ front: '', back: '', deck: 'General', subject_id: null as string | null });
  const [key, setKey] = useState<string | null>(null);
  const k = `${open}-${card?.id ?? 'new'}`;
  if (open && key !== k) { setKey(k); setF({ front: card?.front ?? '', back: card?.back ?? '', deck: card?.deck ?? decks[0] ?? 'General', subject_id: card?.subject_id ?? null }); }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const ok = card ? await run(`/api/v1/flashcards/${card.id}`, { method: 'PATCH', body: f }, { success: 'Card updated' }) : await run('/api/v1/flashcards', { body: f }, { success: 'Card added' });
    if (ok) { if (card) { setKey(null); onClose(); } else setF((x) => ({ ...x, front: '', back: '' })); }
  }
  return (
    <Modal open={open} onClose={() => { setKey(null); onClose(); }} title={card ? 'Edit card' : 'Add flashcards'} description={card ? undefined : 'The form stays open so you can add several in a row.'}
      footer={<><Button variant="ghost" onClick={onClose}>Close</Button><Button type="submit" form="card-form" loading={busy} disabled={!f.front.trim() || !f.back.trim()}>{card ? 'Save' : 'Add card'}</Button></>}>
      <form id="card-form" onSubmit={submit} className="space-y-4">
        <Field label="Front (question)" htmlFor="c-front"><Textarea id="c-front" value={f.front} onChange={(e) => setF({ ...f, front: e.target.value })} maxLength={1000} className="min-h-20" autoFocus /></Field>
        <Field label="Back (answer)" htmlFor="c-back"><Textarea id="c-back" value={f.back} onChange={(e) => setF({ ...f, back: e.target.value })} maxLength={2000} className="min-h-20" /></Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Deck" htmlFor="c-deck"><Input id="c-deck" list="deck-list" value={f.deck} onChange={(e) => setF({ ...f, deck: e.target.value })} maxLength={60} /><datalist id="deck-list">{decks.map((d) => <option key={d} value={d} />)}</datalist></Field>
          <Field label="Subject" htmlFor="c-sub"><SubjectSelect id="c-sub" subjects={subjects} value={f.subject_id} onChange={(v) => setF({ ...f, subject_id: v })} /></Field>
        </div>
      </form>
    </Modal>
  );
}

function BulkImport({ open, onClose, decks }: { open: boolean; onClose: () => void; decks: string[] }) {
  const { run, busy } = useApi();
  const [text, setText] = useState('');
  const [deck, setDeck] = useState(decks[0] ?? 'General');
  const parsed = text.split('\n').map((l) => l.split(/\t| \| | - | :: /)).filter((p) => p.length >= 2 && p[0]!.trim() && p.slice(1).join(' ').trim()).map((p) => ({ front: p[0]!.trim().slice(0, 1000), back: p.slice(1).join(' ').trim().slice(0, 2000) }));
  async function submit() {
    const ok = await run('/api/v1/flashcards/bulk', { body: { cards: parsed.slice(0, 100).map((c) => ({ ...c, deck: deck.trim() || 'General' })) } }, { success: `Imported ${Math.min(100, parsed.length)} cards` });
    if (ok) { setText(''); onClose(); }
  }
  return (
    <Modal open={open} onClose={onClose} wide title="Import cards" description="One card per line: front | back (a tab, ' - ' or ' :: ' also work). Up to 100 at a time."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={busy} disabled={parsed.length === 0}>Import {parsed.length || ''} cards</Button></>}>
      <div className="space-y-4">
        <Field label="Deck" htmlFor="bi-deck"><Input id="bi-deck" list="deck-list-bulk" value={deck} onChange={(e) => setDeck(e.target.value)} maxLength={60} /><datalist id="deck-list-bulk">{decks.map((d) => <option key={d} value={d} />)}</datalist></Field>
        <Textarea aria-label="Cards to import" value={text} onChange={(e) => setText(e.target.value)} className="min-h-56 font-mono text-xs" placeholder={'Mitochondria | Powerhouse of the cell\nH2O | Water'} />
      </div>
    </Modal>
  );
}

export function FlashcardsHub({ cards, subjects }: { cards: Card_[]; subjects: Subject[] }) {
  const { run } = useApi();
  const [view, setView] = useState<View>('decks');
  const [deckFilter, setDeckFilter] = useState<string>('__all__');
  const [session, setSession] = useState<{ type: 'study' | 'quiz'; deck: string } | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [editing, setEditing] = useState<Card_ | null>(null);
  const [q, setQ] = useState('');
  const [now] = useState(() => Date.now());
  const fmt = useFmt();

  const decks = useMemo(() => {
    const m = new Map<string, { total: number; due: number; mastered: number }>();
    for (const c of cards) {
      const d = m.get(c.deck) ?? { total: 0, due: 0, mastered: 0 };
      d.total++;
      if (Date.parse(c.due_at) <= now) d.due++;
      if (c.interval_days >= 21) d.mastered++;
      m.set(c.deck, d);
    }
    return [...m.entries()].sort((a, b) => b[1].due - a[1].due || a[0].localeCompare(b[0]));
  }, [cards, now]);
  const deckNames = decks.map(([d]) => d);
  const dueAll = cards.filter((c) => Date.parse(c.due_at) <= now);

  if (session) {
    const pool = session.deck === '__all__' ? cards : cards.filter((c) => c.deck === session.deck);
    return (
      <div>
        <PageHeader title={session.type === 'study' ? 'Review' : 'Quiz'} description={session.deck === '__all__' ? 'All decks' : session.deck} />
        {session.type === 'study' ? <StudySession cards={pool.filter((c) => Date.parse(c.due_at) <= now)} onExit={() => setSession(null)} /> : <Quiz cards={pool} deck={session.deck} onExit={() => setSession(null)} />}
      </div>
    );
  }

  const manageList = cards.filter((c) => (deckFilter === '__all__' || c.deck === deckFilter) && (!q.trim() || `${c.front} ${c.back}`.toLowerCase().includes(q.trim().toLowerCase())));

  return (
    <div>
      <PageHeader title="Flashcards" description={`${cards.length} cards · ${dueAll.length} due now`}
        actions={<>
          <Button variant="outline" onClick={() => setBulkOpen(true)}><Upload className="size-4" /> Import</Button>
          <Button variant="outline" onClick={() => { setEditing(null); setFormOpen(true); }}><Plus className="size-4" /> Add cards</Button>
          <Button onClick={() => setSession({ type: 'study', deck: '__all__' })} disabled={dueAll.length === 0}><RotateCw className="size-4" /> Review {dueAll.length} due</Button>
        </>} />
      <div className="mb-4"><Tabs label="View" value={view === 'manage' ? 'manage' : 'decks'} onChange={(v) => setView(v)} options={[{ value: 'decks', label: 'Decks' }, { value: 'manage', label: 'All cards' }]} /></div>

      {cards.length === 0 ? (
        <Card><EmptyState icon={<Layers className="size-6" />} title="No flashcards yet" description="Add cards manually, import a list, or generate practice questions from your notes." action={<Button onClick={() => setFormOpen(true)}><Plus className="size-4" /> Add your first card</Button>} /></Card>
      ) : view !== 'manage' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {decks.map(([deck, d]) => (
            <Card key={deck} className="flex flex-col p-5">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-semibold">{deck}</h2>
                {d.due > 0 ? <Badge tone="primary">{d.due} due</Badge> : <Badge tone="accent">Up to date</Badge>}
              </div>
              <p className="mt-1 text-sm text-muted">{d.total} cards · {d.mastered} mastered</p>
              <ProgressBar value={d.mastered} max={d.total} label={`${deck} mastery`} tone="accent" className="mt-3" />
              <div className="mt-4 flex gap-2">
                <Button size="sm" className="flex-1" disabled={d.due === 0} onClick={() => setSession({ type: 'study', deck })}><BookOpen className="size-4" /> Study</Button>
                <Button size="sm" variant="outline" className="flex-1" disabled={d.total < 4} title={d.total < 4 ? 'Quizzes need at least 4 cards' : undefined} onClick={() => setSession({ type: 'quiz', deck })}><GraduationCap className="size-4" /> Quiz</Button>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <div className="flex flex-col gap-2 border-b border-line p-3 sm:flex-row">
            <div className="relative flex-1"><Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" /><Input aria-label="Search cards" placeholder="Search cards" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" /></div>
            <Select aria-label="Deck" value={deckFilter} onChange={(e) => setDeckFilter(e.target.value)} className="sm:w-56!"><option value="__all__">All decks</option>{deckNames.map((d) => <option key={d} value={d}>{d}</option>)}</Select>
          </div>
          <ul className="divide-y divide-line">
            {manageList.map((c) => (
              <li key={c.id} className="flex items-start gap-3 px-5 py-3 text-sm">
                <div className="grid min-w-0 flex-1 gap-1 sm:grid-cols-2 sm:gap-4">
                  <p className="font-medium break-words">{c.front}</p>
                  <p className="text-muted break-words">{c.back}</p>
                </div>
                <div className="hidden w-28 shrink-0 text-right text-xs text-muted md:block">{c.deck}<br />due {fmt.relativeDays(c.due_at).toLowerCase()}</div>
                <button onClick={() => { setEditing(c); setFormOpen(true); }} className="rounded-lg p-1.5 text-subtle hover:bg-surface-2 hover:text-fg" aria-label="Edit card"><Pencil className="size-4" /></button>
                <DeleteButton label="Delete card" message="Delete this card?" onConfirm={() => run(`/api/v1/flashcards/${c.id}`, { method: 'DELETE' }, { success: 'Card deleted' })} />
              </li>
            ))}
            {manageList.length === 0 && <li className="p-6 text-center text-sm text-muted">No cards match.</li>}
          </ul>
        </Card>
      )}
      <CardForm open={formOpen} onClose={() => setFormOpen(false)} card={editing} subjects={subjects} decks={deckNames} />
      <BulkImport open={bulkOpen} onClose={() => setBulkOpen(false)} decks={deckNames} />
    </div>
  );
}
