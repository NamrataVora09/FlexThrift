import { Metadata } from 'next';
import MyProductsView from '@/components/shared/MyProductsView';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'My Products — SuperAdmin — FlexMarket',
  // description: 'Manage superadmin-created products on FlexMarket.',
  title: 'My Products — SuperAdmin — FlexThrift',
  description: 'Manage superadmin-created products on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function SuperAdminMyProductsPage() {
  return <MyProductsView role="super_admin" apiPath="/seller/my-products" uploadPath="/superadmin/upload-product" />;
}
