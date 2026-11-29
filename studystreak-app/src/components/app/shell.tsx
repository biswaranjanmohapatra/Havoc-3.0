'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut, Menu, MoreHorizontal, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Logo } from './logo';
import { MOBILE_TABS, NAV } from './nav';
import { NotificationsBell } from './notifications';
import { ThemeToggle } from './theme-toggle';

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function SidebarNav({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    <nav aria-label="App" className="space-y-6">
      {NAV.map((group) => (
        <div key={group.section}>
          <p className="px-3 pb-1.5 text-[11px] font-semibold tracking-wider text-subtle uppercase">{group.section}</p>
          <ul className="space-y-0.5">
            {group.items.map(({ href, label, icon: Icon }) => {
              const active = isActive(pathname, href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
                      active ? 'bg-primary-soft text-primary' : 'text-muted hover:bg-surface-2 hover:text-fg',
                    )}
                  >
                    <Icon className="size-[18px]" />
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function SignOut({ compact }: { compact?: boolean }) {
  return (
    <form action="/auth/signout" method="post">
      <button type="submit" className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-muted hover:bg-surface-2 hover:text-fg', compact && 'justify-center')}>
        <LogOut className="size-[18px]" /> Sign out
      </button>
    </form>
  );
}

export function AppShell({ children, name, level }: { children: React.ReactNode; name: string; level: number }) {
  const pathname = usePathname();
  const [drawer, setDrawer] = useState(false);
  useEffect(() => {
    document.body.style.overflow = drawer ? 'hidden' : '';
  }, [drawer]);
  const initials = name.split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase() || 'S';

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[264px_1fr]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[70] focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2">Skip to content</a>

      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-surface lg:flex">
        <div className="px-5 py-5"><Logo href="/dashboard" /></div>
        <div className="flex-1 overflow-y-auto px-3 pb-4"><SidebarNav pathname={pathname} /></div>
        <div className="border-t border-line p-3"><SignOut /></div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-bg/85 px-4 backdrop-blur-lg sm:px-6 lg:h-16">
          <button className="grid size-9 place-items-center rounded-lg text-muted hover:bg-surface-2 lg:hidden" onClick={() => setDrawer(true)} aria-label="Open menu">
            <Menu className="size-5" />
          </button>
          <div className="lg:hidden"><Logo href="/dashboard" /></div>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <NotificationsBell />
            <Link href="/profile" className="ml-1 flex items-center gap-2 rounded-xl py-1 pr-1 pl-1 hover:bg-surface-2 sm:pr-3" aria-label="Your profile">
              <span className="grid size-8 place-items-center rounded-full bg-fg text-xs font-semibold text-bg">{initials}</span>
              <span className="hidden text-left sm:block">
                <span className="block max-w-36 truncate text-sm leading-tight font-medium">{name}</span>
                <span className="block text-xs leading-tight text-muted">Level {level}</span>
              </span>
            </Link>
          </div>
        </header>

        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-28 sm:px-6 lg:pt-8 lg:pb-12">{children}</main>
      </div>

      {/* Mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-black/50" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-surface shadow-2xl animate-rise">
            <div className="flex items-center justify-between px-5 py-4">
              <Logo href="/dashboard" />
              <button onClick={() => setDrawer(false)} className="rounded-lg p-1.5 text-muted hover:bg-surface-2" aria-label="Close menu"><X className="size-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 pb-4"><SidebarNav pathname={pathname} onNavigate={() => setDrawer(false)} /></div>
            <div className="border-t border-line p-3"><SignOut /></div>
          </div>
        </div>
      )}

      {/* Mobile bottom navigation */}
      <nav aria-label="Quick" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden">
        <ul className="grid grid-cols-5">
          {MOBILE_TABS.map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <li key={href}>
                <Link href={href} aria-current={active ? 'page' : undefined} className={cn('flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium', active ? 'text-primary' : 'text-muted')}>
                  <Icon className="size-5" />
                  {label}
                </Link>
              </li>
            );
          })}
          <li>
            <button onClick={() => setDrawer(true)} className="flex w-full flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted">
              <MoreHorizontal className="size-5" /> More
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}
