import { Metadata } from 'next';
import HelpView from '@/components/shared/HelpView';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Help — Seller — FlexMarket',
  // description: 'Get help and find answers to common questions on FlexMarket.',
  title: 'Help — Seller — FlexThrift',
  description: 'Get help and find answers to common questions on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function SellerHelpPage() {
  return <HelpView role="seller" />;
}
