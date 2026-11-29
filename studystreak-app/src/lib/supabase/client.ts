'use client';
import { createBrowserClient } from '@supabase/ssr';
import { parseSupabaseConfig } from '@/lib/env';

/** Browser client (anon key only). Used for auth state; data writes go through /api routes. */
export function createBrowserSupabase() {
  const config = parseSupabaseConfig(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  if (!config) throw new Error('Supabase is not configured');
  return createBrowserClient(config.url, config.anonKey);
}
