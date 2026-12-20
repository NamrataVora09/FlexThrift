import { Metadata } from 'next';
import PendingProductsView from '@/components/shared/PendingProductsView';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Pending Products — SuperAdmin — FlexMarket',
  title: 'Pending Products — SuperAdmin — FlexThrift',
  // Gemini-B3_2026-12-20 END
  description: 'Review and approve or reject pending product submissions.',
};

export default async function SuperAdminPendingProductsPage() {
  return <PendingProductsView role="super_admin" apiPath="/superadmin/pending-products" showRatings />;
}
