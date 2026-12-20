import { Metadata } from 'next';
import AdminAllOffersClient from './AdminAllOffersClient';

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'All Offers On Platform — Admin — FlexMarket',
  title: 'All Offers On Platform — Admin — FlexThrift',
  // Gemini-B3_2026-12-20 END
  description: 'View every offer made across the entire platform.',
};

export default function AdminAllOffersPage() {
  return <AdminAllOffersClient />;
}
