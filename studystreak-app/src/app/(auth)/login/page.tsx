import type { Metadata } from 'next';
import { LoginForm } from '../forms';

export const metadata: Metadata = { title: 'Log in' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  return <LoginForm next={sp.next} error={sp.error} notice={sp.signed_out ? 'You have been signed out.' : undefined} />;
}
