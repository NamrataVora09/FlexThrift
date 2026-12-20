import { Metadata } from 'next';
import SeoSettingsView from '@/components/shared/SeoSettingsView';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'SEO Settings — SuperAdmin — FlexMarket',
  // description: 'Configure and optimize meta tags, titles, and keywords for all platform pages on FlexMarket.',
  title: 'SEO Settings — SuperAdmin — FlexThrift',
  description: 'Configure and optimize meta tags, titles, and keywords for all platform pages on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function SeoSettingsPage() {
  return <SeoSettingsView />;
}
