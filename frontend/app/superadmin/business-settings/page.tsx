import { Metadata } from 'next';
import BusinessSettingsView from '@/components/shared/BusinessSettingsView';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Business Settings — SuperAdmin — FlexMarket',
  // description: 'Configure business-wide settings for the FlexMarket platform.',
  title: 'Business Settings — SuperAdmin — FlexThrift',
  description: 'Configure business-wide settings for the FlexThrift platform.',
  // Gemini-B3_2026-12-20 END
};

export default async function BusinessSettingsPage() {
  return <BusinessSettingsView />;
}
