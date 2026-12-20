import { Metadata } from 'next';
import AdvertisementsClient from './AdvertisementsClient';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Advertisements — SuperAdmin — FlexMarket',
  // description: 'Manage advertisements and promotional content on FlexMarket.',
  title: 'Advertisements — SuperAdmin — FlexThrift',
  description: 'Manage advertisements and promotional content on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function AdvertisementsPage() {
  return <AdvertisementsClient />;
}
