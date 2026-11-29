import type { Metadata, Viewport } from 'next';
import { ThemeProvider, themeScript } from '@/components/app/theme';
import { ToastProvider } from '@/components/app/toast';
import { getSiteUrl } from '@/lib/env';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: { default: 'StudyStreak — Study every day, ace every exam', template: '%s · StudyStreak' },
  description: 'StudyStreak is a study planner, focus timer, habit tracker and revision toolkit that helps students build a daily study streak.',
  applicationName: 'StudyStreak',
  openGraph: { title: 'StudyStreak', description: 'Plan, focus, revise and keep your study streak alive.', type: 'website' },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f6f5f1' },
    { media: '(prefers-color-scheme: dark)', color: '#0c0d11' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh">
        <ThemeProvider>
          <ToastProvider>{children}</ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
