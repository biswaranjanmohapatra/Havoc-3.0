// Client-safe result types for the assistant (mirrors lib/ai/assistant.ts output schemas).
export type AiResult =
  | { action: 'timetable'; data: { days: { weekday: string; blocks: { subject: string; minutes: number; focus: string }[] }[]; tips: string[] } }
  | { action: 'study_plan'; data: { overview: string; days: { day: string; items: { title: string; minutes: number; kind: 'study' | 'revision' | 'practice' }[] }[]; tips: string[] } }
  | { action: 'breakdown'; data: { tasks: { title: string; minutes: number }[] } }
  | { action: 'questions'; data: { questions: { type: string; question: string; answer: string }[] } }
  | { action: 'summarize'; data: { summary: string[]; key_terms: string[] } }
  | { action: 'revision'; data: { schedule: { topic: string; dates: string[] }[] } };

export interface AssistantResponse {
  source: 'ai' | 'builtin';
  result: AiResult;
  notice?: string;
}
