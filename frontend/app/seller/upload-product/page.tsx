import { Metadata } from 'next';
import UploadProductView from '@/components/shared/UploadProductView';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Upload Product — Seller — FlexMarket',
  // description: 'List a new product for sale or rent on FlexMarket.',
  title: 'Upload Product — Seller — FlexThrift',
  description: 'List a new product for sale or rent on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function SellerUploadProductPage() {
  return <UploadProductView role="seller" apiBasePath="/seller" redirectPath="/seller/my-products" />;
}
