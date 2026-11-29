/**
 * Request-scoped clock for Server Components. They render once per request, so reading the
 * clock here is deterministic for that render (unlike client components, which re-render).
 */
export function requestTime() {
  const now = Date.now();
  return {
    now,
    iso: new Date(now).toISOString(),
    daysAgoIso: (d: number) => new Date(now - d * 86_400_000).toISOString(),
    daysAheadIso: (d: number) => new Date(now + d * 86_400_000).toISOString(),
  };
}
