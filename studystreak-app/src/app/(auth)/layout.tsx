import { Flame } from 'lucide-react';
import { Logo } from '@/components/app/logo';
import { ThemeToggle } from '@/components/app/theme-toggle';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_minmax(0,560px)]">
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Logo />
          <ThemeToggle />
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</div>
      </div>
      <aside className="relative hidden overflow-hidden bg-fg text-bg lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_20%,#ff7a3355,transparent_55%),radial-gradient(circle_at_20%_90%,#257de033,transparent_50%)]" />
        <div className="relative flex h-full flex-col justify-end p-12">
          <Flame className="size-12 text-primary animate-flicker" />
          <blockquote className="mt-6 font-display text-4xl leading-tight font-semibold">
            &ldquo;We are what we repeatedly do.&rdquo;
          </blockquote>
          <p className="mt-3 opacity-70">A few focused minutes every day add up to remarkable results. Start today and keep the streak alive.</p>
        </div>
      </aside>
    </div>
  );
}
