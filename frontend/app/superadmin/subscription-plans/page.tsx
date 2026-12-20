import { Metadata } from 'next';
import SubscriptionPlansAdmin from '@/components/shared/SubscriptionPlansAdmin';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Subscription Plans — SuperAdmin — FlexMarket',
  // description: 'Manage subscription plans for FlexMarket users.',
  title: 'Subscription Plans — SuperAdmin — FlexThrift',
  description: 'Manage subscription plans for FlexThrift users.',
  // Gemini-B3_2026-12-20 END
};

export default async function SubscriptionPlansPage() {
  return <SubscriptionPlansAdmin />;
}
