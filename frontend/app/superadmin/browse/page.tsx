import { Metadata } from 'next';
import BrowseClient from './BrowseClient';

export const revalidate = 30;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Browse Products — SuperAdmin — FlexMarket',
  // description: 'Browse and manage all marketplace products on FlexMarket.',
  title: 'Browse Products — SuperAdmin — FlexThrift',
  description: 'Browse and manage all marketplace products on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function BrowsePage() {
  return <BrowseClient />;
}
