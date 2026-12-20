import { Metadata } from 'next';
import UploadProductView from '@/components/shared/UploadProductView';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Upload Product — Admin — FlexMarket',
  // description: 'Upload a new product to the FlexMarket platform.',
  title: 'Upload Product — Admin — FlexThrift',
  description: 'Upload a new product to the FlexThrift platform.',
  // Gemini-B3_2026-12-20 END
};

export default async function AdminUploadProductPage() {
  return <UploadProductView role="admin" apiBasePath="/seller" redirectPath="/admin/my-products" />;
}
