export const PROTECTED_PREFIXES = [
  '/dashboard', '/tasks', '/planner', '/focus', '/habits', '/analytics', '/notes', '/flashcards',
  '/assistant', '/groups', '/leaderboard', '/challenges', '/profile', '/settings',
] as const;

export const AUTH_PAGES = ['/login', '/register', '/forgot-password'] as const;

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function isAuthPage(pathname: string): boolean {
  return (AUTH_PAGES as readonly string[]).includes(pathname);
}

/** Only allow same-site relative redirects (prevents open redirects via ?next=). */
export function safeNextPath(next: string | null | undefined, fallback = '/dashboard'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback;
  if (/[\r\n]/.test(next)) return fallback;
  return next;
}
