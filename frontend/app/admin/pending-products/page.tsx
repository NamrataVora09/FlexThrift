import { Metadata } from 'next';
import PendingProductsView from '@/components/shared/PendingProductsView';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Pending Products — Admin — FlexMarket',
  title: 'Pending Products — Admin — FlexThrift',
  // Gemini-B3_2026-12-20 END
  description: 'Review and approve or reject pending product submissions.',
};

export default async function AdminPendingProductsPage() {
  return <PendingProductsView role="admin" apiPath="/admin/pending-products" showRatings />;
}
