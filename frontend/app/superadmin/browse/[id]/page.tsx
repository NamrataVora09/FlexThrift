import { Metadata } from 'next';
import SAProductDetailClient from './ProductDetailClient';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Product Detail — SuperAdmin — FlexMarket',
  // description: 'View detailed product information on FlexMarket.',
  title: 'Product Detail — SuperAdmin — FlexThrift',
  description: 'View detailed product information on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function ProductDetailPage() {
  return <SAProductDetailClient />;
}
