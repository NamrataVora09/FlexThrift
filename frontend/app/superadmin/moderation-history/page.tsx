import { Metadata } from 'next';
import ModerationHistoryView from '@/components/shared/ModerationHistoryView';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Moderation History — SuperAdmin — FlexMarket',
  title: 'Moderation History — SuperAdmin — FlexThrift',
  // Gemini-B3_2026-12-20 END
  description: 'View product moderation history across the platform.',
};

export default async function ModerationHistoryPage() {
  return <ModerationHistoryView role="super_admin" />;
}
