import { Metadata } from 'next';
import UserSubscriptionsClient from './UserSubscriptionsClient';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'User Subscriptions — SuperAdmin — FlexMarket',
  // description: 'Manage user subscription assignments on FlexMarket.',
  title: 'User Subscriptions — SuperAdmin — FlexThrift',
  description: 'Manage user subscription assignments on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function UserSubscriptionsPage() {
  return <UserSubscriptionsClient />;
}
