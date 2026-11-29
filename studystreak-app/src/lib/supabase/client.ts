'use client';
import { createBrowserClient } from '@supabase/ssr';

/** Browser client (anon key only). Used for auth state; data writes go through /api routes. */
export function createBrowserSupabase() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
}
