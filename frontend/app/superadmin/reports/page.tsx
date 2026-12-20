import { Metadata } from 'next';
import ReportsClient from './ReportsClient';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Reports — SuperAdmin — FlexMarket',
  // description: 'Generate and view business reports on FlexMarket.',
  title: 'Reports — SuperAdmin — FlexThrift',
  description: 'Generate and view business reports on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function ReportsPage() {
  return <ReportsClient />;
}
