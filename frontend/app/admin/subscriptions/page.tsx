import { Metadata } from 'next';
import { Suspense } from 'react';
import SubscriptionsView from '@/components/shared/SubscriptionsView';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Subscriptions — Admin — FlexMarket',
  // description: 'View subscription plans on FlexMarket.',
  title: 'Subscriptions — Admin — FlexThrift',
  description: 'View subscription plans on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function AdminSubscriptionsPage() {
  return (
    <Suspense fallback={<div className="text-center py-5"><div className="spinner-border" style={{ color: '#ffc63a' }} /></div>}>
      {/* We pass a generic userType; the view handles admin exemption */}
      <SubscriptionsView role="admin" userType="seller" />
    </Suspense>
  );
}
