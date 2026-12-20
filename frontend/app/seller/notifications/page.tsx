import { Metadata } from 'next';
import NotificationsView from '@/components/shared/NotificationsView';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Notifications — Seller — FlexMarket',
  // description: 'View your latest notifications and updates on FlexMarket.',
  title: 'Notifications — Seller — FlexThrift',
  description: 'View your latest notifications and updates on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function SellerNotificationsPage() {
  return <NotificationsView role="seller" apiPath="/seller/notifications" />;
}
