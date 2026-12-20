import { Metadata } from 'next';
import UploadProductView from '@/components/shared/UploadProductView';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Upload Product — SuperAdmin — FlexMarket',
  // description: 'Upload a new product to the FlexMarket platform.',
  title: 'Upload Product — SuperAdmin — FlexThrift',
  description: 'Upload a new product to the FlexThrift platform.',
  // Gemini-B3_2026-12-20 END
};

export default async function SuperAdminUploadProductPage() {
  return <UploadProductView role="super_admin" apiBasePath="/seller" redirectPath="/superadmin/my-products" />;
}
