import { Metadata } from 'next';
import CmsPagesView from '@/components/shared/CmsPagesView';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'CMS Pages — SuperAdmin — FlexMarket',
  // description: 'Manage CMS content pages on FlexMarket.',
  title: 'CMS Pages — SuperAdmin — FlexThrift',
  description: 'Manage CMS content pages on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function CmsPagesPage() {
  return <CmsPagesView />;
}
