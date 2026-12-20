import { Metadata } from 'next';
import OffersView from '@/components/shared/OffersView';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Offers — Seller — FlexMarket',
  // description: 'Manage incoming offers from buyers on FlexMarket.',
  title: 'Offers — Seller — FlexThrift',
  description: 'Manage incoming offers from buyers on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function SellerOffersPage() {
  return <OffersView role="seller" apiPath="/seller/offers" perspective="seller" />;
}
