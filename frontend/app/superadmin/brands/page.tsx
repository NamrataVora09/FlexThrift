import { Metadata } from 'next';
import BrandsClient from './BrandsClient';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Brands — SuperAdmin — FlexMarket',
  // description: 'Manage seller brands and brand assignments on FlexMarket.',
  title: 'Brands — SuperAdmin — FlexThrift',
  description: 'Manage seller brands and brand assignments on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function BrandsPage() {
  return <BrandsClient />;
}
