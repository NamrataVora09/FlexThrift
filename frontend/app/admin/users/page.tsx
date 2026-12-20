import { Metadata } from 'next';
import UsersView from '@/components/shared/UsersView';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Users — Admin — FlexMarket',
  // description: 'Manage platform users on FlexMarket.',
  title: 'Users — Admin — FlexThrift',
  description: 'Manage platform users on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function AdminUsersPage() {
  return <UsersView role="admin" apiPath="/admin/users" />;
}
