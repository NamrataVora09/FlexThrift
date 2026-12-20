import { Metadata } from 'next';
import ZonesView from '@/components/shared/ZonesView';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Service Zones — SuperAdmin — FlexMarket',
  // description: 'Manage service zones and delivery areas on FlexMarket.',
  title: 'Service Zones — SuperAdmin — FlexThrift',
  description: 'Manage service zones and delivery areas on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function ZonesPage() {
  return <ZonesView />;
}
