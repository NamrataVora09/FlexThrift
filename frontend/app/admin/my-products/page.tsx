import { Metadata } from 'next';
import MyProductsView from '@/components/shared/MyProductsView';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'My Products — Admin — FlexMarket',
  // description: 'Manage admin-created products on FlexMarket.',
  title: 'My Products — Admin — FlexThrift',
  description: 'Manage admin-created products on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function AdminMyProductsPage() {
  return <MyProductsView role="admin" apiPath="/seller/my-products" uploadPath="/admin/upload-product" />;
}
