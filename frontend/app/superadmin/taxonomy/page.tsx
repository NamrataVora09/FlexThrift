import { Metadata } from 'next';
import TaxonomyView from '@/components/shared/TaxonomyView';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Taxonomy — SuperAdmin — FlexMarket',
  title: 'Taxonomy — SuperAdmin — FlexThrift',
  // Gemini-B3_2026-12-20 END
  description: 'Manage product categories and taxonomy structure.',
};

export default async function TaxonomyPage() {
  return <TaxonomyView />;
}
