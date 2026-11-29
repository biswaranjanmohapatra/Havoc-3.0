import Link from 'next/link';
import { LogoMark } from '@/components/app/logo';

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center px-5 text-center">
      <div>
        <LogoMark className="mx-auto size-12" />
        <h1 className="mt-6 font-display text-4xl font-semibold">Page not found</h1>
        <p className="mt-2 text-muted">That page doesn&apos;t exist or has moved.</p>
        <Link href="/dashboard" className="mt-6 inline-flex h-10 items-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-fg">Go to dashboard</Link>
      </div>
    </div>
  );
}
