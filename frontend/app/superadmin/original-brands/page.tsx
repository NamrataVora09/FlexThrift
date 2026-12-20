import { Metadata } from 'next';
import OriginalBrandsClient from './OriginalBrandsClient';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Original Brands — SuperAdmin — FlexMarket',
  // description: 'Manage certified brand catalog on FlexMarket.',
  title: 'Original Brands — SuperAdmin — FlexThrift',
  description: 'Manage certified brand catalog on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function OriginalBrandsPage() {
  return <OriginalBrandsClient />;
}
