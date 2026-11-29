import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { safeNextPath } from '@/lib/routes';

/** PKCE callback for email verification, magic links and password recovery. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get('code');
  const next = safeNextPath(searchParams.get('next'));
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, origin));
  }
  const errorCode = searchParams.get('error_code') ?? 'link_invalid';
  return NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(errorCode)}`, origin));
}
