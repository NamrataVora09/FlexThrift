import { Metadata } from 'next';
import SellerDashboardClient from './SellerDashboardClient';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Seller Dashboard — FlexMarket',
  // description: 'Manage your products, track offers and grow your business on FlexMarket.',
  title: 'Seller Dashboard — FlexThrift',
  description: 'Manage your products, track offers and grow your business on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function SellerDashboardPage() {
  return <SellerDashboardClient />;
}
