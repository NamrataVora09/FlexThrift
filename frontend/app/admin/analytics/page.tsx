import { Metadata } from 'next';
import AnalyticsView from '@/components/shared/AnalyticsView';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Analytics — Admin — FlexMarket',
  // description: 'View your sales analytics and performance metrics on FlexMarket.',
  title: 'Analytics — Admin — FlexThrift',
  description: 'View your sales analytics and performance metrics on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function AdminAnalyticsPage() {
  return <AnalyticsView role="admin" />;
}
