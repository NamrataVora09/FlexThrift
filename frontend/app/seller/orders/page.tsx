import { Metadata } from 'next';
import OrdersView from '@/components/shared/OrdersView';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Orders — Seller — FlexMarket',
  // description: 'Track and manage your orders on FlexMarket.',
  title: 'Orders — Seller — FlexThrift',
  description: 'Track and manage your orders on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function SellerOrdersPage() {
  return <OrdersView role="seller" apiPath="/seller/orders" perspective="seller" />;
}
