import { Metadata } from 'next';
import ModerationHistoryView from '@/components/shared/ModerationHistoryView';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Moderation History — Admin — FlexMarket',
  // description: 'View product moderation history on FlexMarket.',
  title: 'Moderation History — Admin — FlexThrift',
  description: 'View product moderation history on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function AdminModerationHistoryPage() {
  return <ModerationHistoryView role="admin" />;
}
