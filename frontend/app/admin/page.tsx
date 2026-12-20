import { Metadata } from 'next';
import AdminDashboardClient from './AdminDashboardClient';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Admin Dashboard — FlexMarket',
  // description: 'Platform administration dashboard for FlexMarket.',
  title: 'Admin Dashboard — FlexThrift',
  description: 'Platform administration dashboard for FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function AdminDashboardPage() {
  return <AdminDashboardClient />;
}
