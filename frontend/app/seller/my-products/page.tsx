import { Metadata } from 'next';
import MyProductsView from '@/components/shared/MyProductsView';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'My Products — Seller — FlexMarket',
  // description: 'View and manage all your listed products on FlexMarket.',
  title: 'My Products — Seller — FlexThrift',
  description: 'View and manage all your listed products on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function SellerMyProductsPage() {
  return <MyProductsView role="seller" apiPath="/seller/my-products" uploadPath="/seller/upload-product" />;
}
