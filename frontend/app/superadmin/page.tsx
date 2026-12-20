import { Metadata } from 'next';
import SuperAdminDashboardClient from './SuperAdminDashboardClient';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'SuperAdmin Dashboard — FlexMarket',
  // description: 'Comprehensive platform analytics and management dashboard for FlexMarket.',
  title: 'SuperAdmin Dashboard — FlexThrift',
  description: 'Comprehensive platform analytics and management dashboard for FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function SuperAdminDashboardPage() {
  return <SuperAdminDashboardClient />;
}
