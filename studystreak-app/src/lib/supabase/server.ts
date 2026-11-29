import 'server-only';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { getSupabaseConfig } from '@/lib/env';

/** Supabase client bound to the current request's auth cookies. All queries run under RLS. */
export async function createClient(): Promise<SupabaseClient> {
  const config = getSupabaseConfig();
  if (!config) throw new Error('Supabase is not configured');
  const cookieStore = await cookies();
  return createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
        } catch {
          // Called from a Server Component; the proxy refreshes the session instead.
        }
      },
    },
  });
}

/**
 * Validates the session with Supabase Auth (not just by reading the cookie) and returns the user.
 * Returns null when signed out or when the token is invalid/expired.
 */
export async function getAuthenticatedUser(): Promise<{ supabase: SupabaseClient; user: User } | null> {
  if (!getSupabaseConfig()) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return { supabase, user: data.user };
}
