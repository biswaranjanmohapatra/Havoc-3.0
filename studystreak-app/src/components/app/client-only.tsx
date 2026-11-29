'use client';
import { useSyncExternalStore, type ReactNode } from 'react';

const noop = () => () => {};

/** Renders children only after hydration (for components whose first render depends on browser storage). */
export function ClientOnly({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  return mounted ? children : fallback;
}
