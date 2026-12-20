// Gemini-B5_2026-12-20 START
// OLD CODE — retained in BrowseClient.tsx; this Server Component wrapper provides SSR generateMetadata().
import type { Metadata } from 'next';
import { Suspense } from 'react';
import BrowseClient from './BrowseClient';
import { getSeoSetting } from '@/lib/server-fetch';
import { getSiteUrl } from '@/lib/seo';

export const revalidate = 0;

export async function generateMetadata(): Promise<Metadata> {
  const seo = await getSeoSetting('browse');
  const title = seo?.title || 'Browse Designer Fashion to Rent & Buy — FlexThrift';
  const description =
    seo?.meta_description ||
    'Explore curated designer wear, bridal lehengas, ethnic outfits, and pre-loved luxury fashion available for rent or purchase across India.';
  const canonicalUrl = `${getSiteUrl()}/buyer/browse`;

  return {
    title,
    description,
    ...(seo?.meta_keywords ? { keywords: seo.meta_keywords } : {}),
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: seo?.og_title || title,
      description: seo?.og_description || description,
      url: canonicalUrl,
      type: 'website',
    },
  };
}

export default function BuyerBrowsePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen d-flex align-items-center justify-content-center">
          <div className="spinner-border text-warning" role="status" />
        </div>
      }
    >
      <BrowseClient />
    </Suspense>
  );
}
// Gemini-B5_2026-12-20 END
