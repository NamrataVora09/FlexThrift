// Gemini-B5_2026-12-20 START
// OLD CODE — retained for reference (moved to CmsPageClient.tsx without client-only SeoManager)
/*
'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { api } from '@/lib/api';
import LandingNavbar from '@/components/layout/LandingNavbar';
import Footer from '@/components/layout/Footer';
import SeoManager from '@/components/shared/SeoManager';
...
*/

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import CmsPageClient, { CmsPage } from './CmsPageClient';
import { getSeoSetting } from '@/lib/server-fetch';
import { getApiBaseUrl, getSiteUrl } from '@/lib/seo';

export const revalidate = 0;

const API_BASE = getApiBaseUrl();

async function fetchCmsPageServer(slug: string): Promise<{ page: CmsPage | null; is404: boolean }> {
  try {
    const res = await fetch(`${API_BASE}/cms-page/${encodeURIComponent(slug)}`, {
      cache: 'no-store',
    });
    if (res.status === 404) {
      return { page: null, is404: true };
    }
    if (!res.ok) {
      return { page: null, is404: false };
    }
    const json = await res.json();
    if (json?.success && json?.data) {
      return { page: json.data as CmsPage, is404: false };
    }
    return { page: null, is404: false };
  } catch {
    return { page: null, is404: false };
  }
}

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const cleanSlug = (params.slug || '').trim();
  const [cmsResult, seo] = await Promise.all([
    fetchCmsPageServer(cleanSlug),
    getSeoSetting(`cms_${cleanSlug}`),
  ]);

  const cms = cmsResult.page;
  if (!cms && !seo) {
    return {
      title: 'Page Not Found — FlexThrift',
    };
  }

  const title = seo?.title || (cms ? `${cms.title} — FlexThrift Luxury Fashion Platform` : 'FlexThrift');
  const plainDesc = cms?.content
    ? cms.content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160)
    : undefined;
  const description = seo?.meta_description || plainDesc || `${cms?.title || 'Information'} on FlexThrift.`;
  const canonicalUrl = `${getSiteUrl()}/${encodeURIComponent(cleanSlug)}`;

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

export default async function PublicCmsPage({
  params,
}: {
  params: { slug: string };
}) {
  const cleanSlug = (params.slug || '').trim();
  const { page, is404 } = await fetchCmsPageServer(cleanSlug);

  if (is404) {
    notFound();
  }

  return <CmsPageClient slug={cleanSlug} initialPage={page} initialNotFound={false} />;
}
// Gemini-B5_2026-12-20 END
