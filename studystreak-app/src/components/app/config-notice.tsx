import { Settings2 } from 'lucide-react';
import { Logo } from './logo';

export function ConfigNotice() {
  return (
    <div className="grid min-h-dvh place-items-center px-5">
      <div className="max-w-lg rounded-2xl border border-line bg-surface p-8 shadow-card">
        <Logo />
        <div className="mt-6 flex items-center gap-2 font-semibold"><Settings2 className="size-5 text-primary" /> Configuration required</div>
        <p className="mt-2 text-sm text-muted">
          This deployment has no Supabase project connected, so accounts and data are unavailable. Set
          <code className="mx-1 rounded bg-surface-2 px-1">NEXT_PUBLIC_SUPABASE_URL</code> and
          <code className="mx-1 rounded bg-surface-2 px-1">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>, apply the SQL migrations, and redeploy.
        </p>
      </div>
    </div>
  );
}
