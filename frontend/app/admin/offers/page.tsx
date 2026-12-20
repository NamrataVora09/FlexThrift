import { Metadata } from 'next';
import AdminOffersClient from './AdminOffersClient';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Offers — Admin — FlexMarket',
  // description: 'Manage offers on your products on FlexMarket.',
  title: 'Offers — Admin — FlexThrift',
  description: 'Manage offers on your products on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function AdminOffersPage() {
  return <AdminOffersClient />;
}

