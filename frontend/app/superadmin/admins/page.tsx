import { Metadata } from 'next';
import AdminsClient from './AdminsClient';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Manage Admins — SuperAdmin — FlexMarket',
  // description: 'Manage admin accounts, permissions, and roles on FlexMarket.',
  title: 'Manage Admins — SuperAdmin — FlexThrift',
  description: 'Manage admin accounts, permissions, and roles on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function AdminsPage() {
  return <AdminsClient />;
}
