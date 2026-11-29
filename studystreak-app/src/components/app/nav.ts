import {
  BarChart3, Bot, CalendarClock, Flag, Layers, LayoutDashboard, ListTodo, NotebookPen, Repeat, Settings, Timer, Trophy, User, Users,
} from 'lucide-react';

export const NAV = [
  { section: 'Overview', items: [{ href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard }] },
  {
    section: 'Study',
    items: [
      { href: '/tasks', label: 'My Tasks', icon: ListTodo },
      { href: '/planner', label: 'Study Planner', icon: CalendarClock },
      { href: '/focus', label: 'Focus Room', icon: Timer },
      { href: '/habits', label: 'Habit Tracker', icon: Repeat },
    ],
  },
  {
    section: 'Learn',
    items: [
      { href: '/notes', label: 'Notes', icon: NotebookPen },
      { href: '/flashcards', label: 'Flashcards', icon: Layers },
      { href: '/assistant', label: 'AI Assistant', icon: Bot },
      { href: '/analytics', label: 'Analytics', icon: BarChart3 },
    ],
  },
  {
    section: 'Community',
    items: [
      { href: '/groups', label: 'Study Groups', icon: Users },
      { href: '/leaderboard', label: 'Leaderboard', icon: Trophy },
      { href: '/challenges', label: 'Challenges', icon: Flag },
    ],
  },
  {
    section: 'Account',
    items: [
      { href: '/profile', label: 'Profile', icon: User },
      { href: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

export const MOBILE_TABS = [
  { href: '/dashboard', label: 'Home', icon: LayoutDashboard },
  { href: '/tasks', label: 'Tasks', icon: ListTodo },
  { href: '/focus', label: 'Focus', icon: Timer },
  { href: '/planner', label: 'Plan', icon: CalendarClock },
];
