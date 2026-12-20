import { Metadata } from 'next';
import CouponsView from '@/components/shared/CouponsView';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Coupons — SuperAdmin — FlexMarket',
  // description: 'Create and manage discount coupons on FlexMarket.',
  title: 'Coupons — SuperAdmin — FlexThrift',
  description: 'Create and manage discount coupons on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function CouponsPage() {
  return <CouponsView />;
}
