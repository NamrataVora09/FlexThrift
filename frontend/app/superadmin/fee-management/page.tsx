import { Metadata } from 'next';
import FeeManagementClient from './FeeManagementClient';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Fee Management — SuperAdmin — FlexMarket',
  // description: 'Configure platform charges and fees on FlexMarket.',
  title: 'Fee Management — SuperAdmin — FlexThrift',
  description: 'Configure platform charges and fees on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function FeeManagementPage() {
  return <FeeManagementClient />;
}
