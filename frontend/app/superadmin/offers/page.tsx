import { Metadata } from 'next';
import OffersClient from './OffersClient';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'All Offers — SuperAdmin — FlexMarket',
  // description: 'View and manage all platform offers on FlexMarket.',
  title: 'All Offers — SuperAdmin — FlexThrift',
  description: 'View and manage all platform offers on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function AllOffersPage() {
  return <OffersClient />;
}
