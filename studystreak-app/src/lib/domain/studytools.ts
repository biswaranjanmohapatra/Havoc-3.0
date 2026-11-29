/**
 * Deterministic study generators. They are the non-AI fallback for the AI Study Assistant and
 * power the planner's "exam plan" feature, so they must be useful on their own.
 */
import { addDays, diffDays, weekdayIndex } from './dates';

export interface PlanItem {
  day: string;
  title: string;
  kind: 'study' | 'revision' | 'practice';
  minutes: number;
  topic: string;
}

export const REVISION_OFFSETS = [1, 3, 7, 14, 30];

/** Spaced revision dates for one topic first learnt on `learnedOn`, stopping before `until`. */
export function revisionDates(learnedOn: string, until?: string): string[] {
  return REVISION_OFFSETS.map((o) => addDays(learnedOn, o)).filter((d) => !until || d < until);
}

/**
 * Exam preparation plan: topics are learnt in the first ~65% of the available days, every topic gets
 * spaced revision afterwards, and the final day(s) are reserved for practice exams.
 */
export function buildExamPlan(input: { topics: string[]; examDay: string; today: string; dailyMinutes: number }): PlanItem[] {
  const topics = input.topics.map((t) => t.trim()).filter(Boolean);
  const daysLeft = diffDays(input.examDay, input.today);
  if (topics.length === 0 || daysLeft <= 0) return [];
  const daily = Math.max(15, input.dailyMinutes);
  const items: PlanItem[] = [];
  const practiceDays = daysLeft >= 4 ? 1 : 0;
  const learnSpan = Math.max(1, Math.min(daysLeft - practiceDays, Math.ceil((daysLeft - practiceDays) * 0.65)));
  const perDay = Math.ceil(topics.length / learnSpan);

  const learnedOn = new Map<string, string>();
  topics.forEach((topic, i) => {
    const day = addDays(input.today, Math.min(learnSpan - 1, Math.floor(i / perDay)));
    learnedOn.set(topic, day);
  });

  const lastStudyDay = addDays(input.examDay, -practiceDays);
  const byDay = new Map<string, { topic: string; kind: PlanItem['kind'] }[]>();
  const push = (day: string, topic: string, kind: PlanItem['kind']) => {
    const list = byDay.get(day) ?? [];
    list.push({ topic, kind });
    byDay.set(day, list);
  };
  for (const topic of topics) {
    const day = learnedOn.get(topic)!;
    push(day, topic, 'study');
    for (const r of revisionDates(day, lastStudyDay)) push(r, topic, 'revision');
  }
  // Every topic gets one final review just before the exam.
  const finalReview = addDays(lastStudyDay, -1);
  if (finalReview >= input.today) {
    for (const topic of topics) {
      const existing = byDay.get(finalReview) ?? [];
      if (!existing.some((e) => e.topic === topic)) push(finalReview, topic, 'revision');
    }
  }

  for (const [day, list] of [...byDay.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
    // Study counts double the weight of a revision slot when sharing out the day's minutes.
    const weight = list.reduce((s, e) => s + (e.kind === 'study' ? 2 : 1), 0);
    for (const e of list) {
      const minutes = Math.max(10, Math.round(((e.kind === 'study' ? 2 : 1) / weight) * daily / 5) * 5);
      items.push({ day, topic: e.topic, kind: e.kind, minutes, title: `${e.kind === 'study' ? 'Learn' : 'Revise'}: ${e.topic}` });
    }
  }
  if (practiceDays) {
    items.push({ day: lastStudyDay, topic: 'All topics', kind: 'practice', minutes: daily, title: 'Practice exam under timed conditions' });
  }
  return items;
}

/** Weekly timetable: shares each weekday's minutes between subjects in proportion to their weight. */
export function buildWeeklyTimetable(input: {
  subjects: { name: string; weight: number }[];
  minutesPerWeekday: number[];
  blockMinutes: number;
}): { weekday: number; subject: string; minutes: number }[][] {
  const subjects = input.subjects.filter((s) => s.name.trim() && s.weight > 0);
  if (subjects.length === 0) return Array.from({ length: 7 }, () => []);
  const block = Math.max(15, input.blockMinutes);
  const totalWeight = subjects.reduce((s, x) => s + x.weight, 0);
  const credit = new Map(subjects.map((s) => [s.name, 0]));
  return input.minutesPerWeekday.slice(0, 7).map((minutes, weekday) => {
    const slots = Math.floor(minutes / block);
    const day: { weekday: number; subject: string; minutes: number }[] = [];
    for (let i = 0; i < slots; i++) {
      // Weighted round-robin ("largest credit first") keeps subjects interleaved across the week.
      for (const s of subjects) credit.set(s.name, credit.get(s.name)! + s.weight / totalWeight);
      const pick = [...credit.entries()].sort((a, b) => b[1] - a[1])[0]![0];
      credit.set(pick, credit.get(pick)! - 1);
      const last = day[day.length - 1];
      if (last && last.subject === pick) last.minutes += block;
      else day.push({ weekday, subject: pick, minutes: block });
    }
    return day;
  });
}

/** Breaks a topic (or a comma/newline separated list of subtopics) into concrete study tasks. */
export function breakDownTopic(topic: string, totalMinutes = 180): { title: string; minutes: number }[] {
  const parts = topic
    .split(/[\n,;]+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 12);
  if (parts.length === 0) return [];
  const steps: [string, number][] = [
    ['Skim an overview of', 0.1],
    ['Read and take notes on', 0.3],
    ['Make flashcards for', 0.15],
    ['Work practice problems on', 0.3],
    ['Self-test and fix gaps in', 0.15],
  ];
  const perPart = totalMinutes / parts.length;
  return parts.flatMap((p) =>
    steps.map(([verb, share]) => ({ title: `${verb} ${p}`, minutes: Math.max(10, Math.round((perPart * share) / 5) * 5) })),
  );
}

const STOPWORDS = new Set(
  ('a an the and or but if then so of to in on at by for with from as is are was were be been being this that these those ' +
    'it its it\'s into than too very can will just not no yes do does did done have has had having you your we our they ' +
    'their them he she his her i me my also such which who whom what when where why how all any each few more most other ' +
    'some own same only both about above below between through during before after again further once here there over under ' +
    'up down out off would could should may might must shall per via etc using used use one two three')
    .split(/\s+/),
);

export function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 20 && s.length <= 600);
}

function words(text: string): string[] {
  return (text.toLowerCase().match(/[a-z][a-z0-9'-]{2,}/g) ?? []).filter((w) => !STOPWORDS.has(w));
}

export function keyTerms(text: string, limit = 8): string[] {
  const freq = new Map<string, number>();
  for (const w of words(text)) freq.set(w, (freq.get(w) ?? 0) + 1);
  return [...freq.entries()]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([w]) => w);
}

/** Extractive summary: highest-scoring sentences (by term frequency), kept in original order. */
export function summarize(text: string, maxSentences = 5): { summary: string[]; keyTerms: string[] } {
  const sentences = splitSentences(text);
  if (sentences.length === 0) return { summary: [], keyTerms: [] };
  const freq = new Map<string, number>();
  for (const w of words(text)) freq.set(w, (freq.get(w) ?? 0) + 1);
  const scored = sentences.map((s, index) => {
    const ws = words(s);
    const score = ws.length === 0 ? 0 : ws.reduce((sum, w) => sum + (freq.get(w) ?? 0), 0) / Math.sqrt(ws.length);
    return { s, index, score: score * (index === 0 ? 1.15 : 1) };
  });
  const top = [...scored].sort((a, b) => b.score - a.score).slice(0, Math.min(maxSentences, sentences.length));
  return { summary: top.sort((a, b) => a.index - b.index).map((t) => t.s), keyTerms: keyTerms(text) };
}

export interface PracticeQuestion {
  type: 'definition' | 'cloze' | 'explain';
  question: string;
  answer: string;
}

/** Generates practice questions from notes: definitions ("X is Y"), fill-in-the-blank, and explain prompts. */
export function generateQuestions(text: string, limit = 8): PracticeQuestion[] {
  const out: PracticeQuestion[] = [];
  const seen = new Set<string>();
  const sentences = splitSentences(text);
  const terms = keyTerms(text, 20);

  for (const s of sentences) {
    const m = s.match(/^([A-Z][\w\s'()-]{2,60}?)\s+(?:is|are|refers to|means)\s+(.{10,})$/);
    if (m && out.length < limit) {
      const subject = m[1]!.trim();
      if (!seen.has(subject.toLowerCase())) {
        seen.add(subject.toLowerCase());
        out.push({ type: 'definition', question: `What ${/\bare\b/.test(s.slice(subject.length, subject.length + 6)) ? 'are' : 'is'} ${subject}?`, answer: m[2]!.replace(/\.$/, '') });
      }
    }
  }
  for (const s of sentences) {
    if (out.length >= limit) break;
    const term = terms.find((t) => new RegExp(`\\b${t}\\b`, 'i').test(s) && !seen.has(`cloze:${t}`));
    if (!term) continue;
    seen.add(`cloze:${term}`);
    out.push({ type: 'cloze', question: s.replace(new RegExp(`\\b${term}\\b`, 'i'), '_____'), answer: term });
  }
  for (const t of terms) {
    if (out.length >= limit) break;
    if (seen.has(`explain:${t}`)) continue;
    seen.add(`explain:${t}`);
    const context = sentences.find((s) => new RegExp(`\\b${t}\\b`, 'i').test(s)) ?? '';
    out.push({ type: 'explain', question: `Explain "${t}" in your own words and give an example.`, answer: context });
  }
  return out.slice(0, limit);
}

/** Simple weekday helper for UI labels. */
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export { weekdayIndex };
