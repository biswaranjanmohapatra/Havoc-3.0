import Link from 'next/link';

export function LogoMark({ className = 'size-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <rect width="64" height="64" rx="16" className="fill-fg" />
      <path d="M33.5 10c2 8.5 12.5 13 12.5 25a14 14 0 0 1-28 0c0-6 3-10 6-13 .5 4 2.5 6.5 5 7.5C28 23 30 16 33.5 10Z" fill="#ff7a33" />
      <path d="M32 33c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-5 3.5-6 .3 1.5 1.2 2.6 2.5 3-.5-3 0-5.5 0-8Z" fill="#ffd2b3" />
    </svg>
  );
}

export function Logo({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5 font-semibold tracking-tight" aria-label="StudyStreak home">
      <LogoMark />
      <span className="text-[17px]">StudyStreak</span>
    </Link>
  );
}
