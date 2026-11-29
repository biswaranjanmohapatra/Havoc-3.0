import 'server-only';
import type { ZodType } from 'zod';
import * as v from '@/lib/validation';

export interface ResourceConfig {
  table: string;
  /** Column that holds the owner id, injected server-side on create. */
  ownerColumn: 'user_id' | 'owner_id' | 'created_by' | null;
  create?: ZodType<Record<string, unknown>>;
  update?: ZodType<Record<string, unknown>>;
  allowDelete: boolean;
  order: { column: string; ascending: boolean };
  /** Max writes per minute per user for this resource. */
  writeLimit: number;
}

const r = (c: ResourceConfig) => c;

export const RESOURCES: Record<string, ResourceConfig> = {
  subjects: r({ table: 'subjects', ownerColumn: 'user_id', create: v.subjectCreate, update: v.subjectUpdate, allowDelete: true, order: { column: 'name', ascending: true }, writeLimit: 60 }),
  tasks: r({ table: 'study_tasks', ownerColumn: 'user_id', create: v.taskCreate, update: v.taskUpdate, allowDelete: true, order: { column: 'due_at', ascending: true }, writeLimit: 120 }),
  sessions: r({ table: 'study_sessions', ownerColumn: 'user_id', create: v.sessionCreate as unknown as ZodType<Record<string, unknown>>, allowDelete: true, order: { column: 'started_at', ascending: false }, writeLimit: 60 }),
  planner: r({ table: 'planner_blocks', ownerColumn: 'user_id', create: v.plannerCreate, update: v.plannerUpdate, allowDelete: true, order: { column: 'starts_at', ascending: true }, writeLimit: 120 }),
  exams: r({ table: 'exams', ownerColumn: 'user_id', create: v.examCreate, update: v.examUpdate, allowDelete: true, order: { column: 'exam_date', ascending: true }, writeLimit: 60 }),
  habits: r({ table: 'study_habits', ownerColumn: 'user_id', create: v.habitCreate, update: v.habitUpdate, allowDelete: true, order: { column: 'created_at', ascending: true }, writeLimit: 60 }),
  notes: r({ table: 'study_notes', ownerColumn: 'user_id', create: v.noteCreate, update: v.noteUpdate, allowDelete: true, order: { column: 'updated_at', ascending: false }, writeLimit: 120 }),
  flashcards: r({ table: 'flashcards', ownerColumn: 'user_id', create: v.flashcardCreate, update: v.flashcardUpdate, allowDelete: true, order: { column: 'due_at', ascending: true }, writeLimit: 200 }),
  'quiz-attempts': r({ table: 'quiz_attempts', ownerColumn: 'user_id', create: v.quizAttemptCreate as unknown as ZodType<Record<string, unknown>>, allowDelete: false, order: { column: 'created_at', ascending: false }, writeLimit: 60 }),
  groups: r({ table: 'study_groups', ownerColumn: 'owner_id', create: v.groupCreate, update: v.groupUpdate, allowDelete: true, order: { column: 'created_at', ascending: false }, writeLimit: 20 }),
  challenges: r({ table: 'challenges', ownerColumn: 'created_by', create: v.groupChallengeCreate as unknown as ZodType<Record<string, unknown>>, allowDelete: true, order: { column: 'ends_at', ascending: true }, writeLimit: 20 }),
  notifications: r({ table: 'notifications', ownerColumn: null, allowDelete: true, order: { column: 'created_at', ascending: false }, writeLimit: 200 }),
};

export function getResource(name: string): ResourceConfig | null {
  return Object.hasOwn(RESOURCES, name) ? RESOURCES[name]! : null;
}
