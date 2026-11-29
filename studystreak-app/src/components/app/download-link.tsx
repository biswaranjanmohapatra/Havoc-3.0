import type { ReactNode } from 'react';

/** Plain anchor for file downloads served by API routes (not page navigation, so not <Link>). */
export function DownloadLink({ href, children }: { href: `/api/${string}`; children: ReactNode }) {
  return (
    <a href={href} download className="inline-flex h-10 items-center gap-2 rounded-xl border border-line-strong bg-surface px-4 text-sm font-medium hover:bg-surface-2">
      {children}
    </a>
  );
}
