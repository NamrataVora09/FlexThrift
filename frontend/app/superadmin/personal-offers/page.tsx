import { Metadata } from 'next';
import SuperAdminPersonalOffersClient from './SuperAdminPersonalOffersClient';

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'My Offers — SuperAdmin — FlexMarket',
  title: 'My Offers — SuperAdmin — FlexThrift',
  // Gemini-B3_2026-12-20 END
  description: 'Manage your personal sent and received offers.',
};

export default function SuperAdminPersonalOffersPage() {
  return <SuperAdminPersonalOffersClient />;
}
