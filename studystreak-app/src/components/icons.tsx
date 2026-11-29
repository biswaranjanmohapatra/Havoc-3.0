import {
  Award, BookOpen, Brain, Check, CheckCheck, Clock, Code, Crown, Droplet, Dumbbell, Flame, Footprints, GraduationCap, Hourglass, Layers, ListChecks, Moon, Music, PenLine, Repeat, Sparkles, Sun, Swords, Target, Timer, Trophy, Users, Zap,
  type LucideIcon,
} from 'lucide-react';

/** Whitelisted icon names stored in the database (habits, achievements). */
export const ICONS: Record<string, LucideIcon> = {
  award: Award, 'book-open': BookOpen, brain: Brain, check: Check, 'check-check': CheckCheck, clock: Clock, code: Code, crown: Crown, droplet: Droplet,
  dumbbell: Dumbbell, flame: Flame, footprints: Footprints, 'graduation-cap': GraduationCap, hourglass: Hourglass, layers: Layers, 'list-checks': ListChecks,
  moon: Moon, music: Music, 'pen-line': PenLine, repeat: Repeat, sparkles: Sparkles, sun: Sun, swords: Swords, target: Target, timer: Timer, trophy: Trophy, users: Users, zap: Zap,
};

export const HABIT_ICONS = ['target', 'book-open', 'brain', 'pen-line', 'dumbbell', 'moon', 'droplet', 'sun', 'music', 'code'];

export function DynamicIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? Award;
  return <Icon className={className} aria-hidden />;
}
