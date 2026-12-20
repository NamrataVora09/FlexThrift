import { Metadata } from 'next';
import AnalyticsView from '@/components/shared/AnalyticsView';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Analytics — Super Admin — FlexMarket',
  // description: 'View your sales analytics and performance metrics on FlexMarket.',
  title: 'Analytics — Super Admin — FlexThrift',
  description: 'View your sales analytics and performance metrics on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function SuperAdminAnalyticsPage() {
  return <AnalyticsView role="super_admin" />;
}
