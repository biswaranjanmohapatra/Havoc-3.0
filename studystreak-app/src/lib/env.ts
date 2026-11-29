/** Public Supabase configuration. Returns null when the app has not been configured yet. */
export function getSupabaseConfig(): { url: string; anonKey: string } | null {
  return parseSupabaseConfig(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

/** Accepts only a real http(s) URL and a non-empty key, so a bad .env value can't crash requests. */
export function parseSupabaseConfig(rawUrl: string | undefined, rawKey: string | undefined): { url: string; anonKey: string } | null {
  const url = rawUrl?.trim().replace(/^["']|["']$/g, '');
  const anonKey = rawKey?.trim().replace(/^["']|["']$/g, '');
  if (!url || !anonKey) return null;
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  } catch {
    return null;
  }
  return { url: url.replace(/\/$/, ''), anonKey };
}

export function getSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/$/, '');
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return 'http://localhost:3000';
}

/** True when a server-side AI key is configured. Never exposes the key itself. */
export function isAiConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}
