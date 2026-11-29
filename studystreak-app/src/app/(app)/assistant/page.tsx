import type { Metadata } from 'next';
import { getSubjects } from '@/lib/data';
import { isAiConfigured } from '@/lib/env';
import { Assistant } from '@/features/assistant/assistant';

export const metadata: Metadata = { title: 'AI Study Assistant' };

export default async function AssistantPage() {
  return <Assistant aiConfigured={isAiConfigured()} subjects={await getSubjects()} />;
}
