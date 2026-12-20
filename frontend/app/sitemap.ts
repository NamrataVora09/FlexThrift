// Gemini-B3_2026-12-20 START
import type { MetadataRoute } from 'next';
import { getApiBaseUrl, getSiteUrl, isPrivateSeoRoute, toProductSlug } from '@/lib/seo';

export const revalidate = 3600;

const API_BASE = getApiBaseUrl();

interface SitemapProduct {
  id: number | string;
  title: string;
  updated_at?: string | null;
  created_at?: string | null;
}

interface SitemapCmsPage {
  slug: string;
  updated_at?: string | null;
  created_at?: string | null;
}

function parseSafeDate(raw?: string | null): Date {
  if (!raw) return new Date();
  const parsed = new Date(raw.includes('T') ? raw : raw.replace(' ', 'T'));
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const seen = new Set<string>();
  const entries: MetadataRoute.Sitemap = [];

  const pushEntry = (
    path: string,
    changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'],
    priority: number,
    lastModified?: Date
  ) => {
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const url = `${siteUrl}${cleanPath === '/' ? '' : cleanPath}`;
    if (seen.has(url)) return;
    seen.add(url);
    entries.push({
      url,
      lastModified: lastModified || new Date(),
      changeFrequency,
      priority,
    });
  };

  pushEntry('/', 'daily', 1.0);
  pushEntry('/buyer/browse', 'hourly', 0.9);
  pushEntry('/register', 'monthly', 0.5);

  try {
    const res = await fetch(`${API_BASE}/sitemap-data`, {
      next: { revalidate: 3600 },
    });
    if (res.ok) {
      const json = await res.json();
      const cmsPages: SitemapCmsPage[] = Array.isArray(json?.data?.cms_pages)
        ? json.data.cms_pages
        : [];
      const products: SitemapProduct[] = Array.isArray(json?.data?.products)
        ? json.data.products
        : [];

      for (const cms of cmsPages) {
        const slug = (cms.slug || '').trim().replace(/^\/+/, '');
        if (!slug) continue;
        const route = `/${slug}`;
        if (isPrivateSeoRoute(route)) continue;
        pushEntry(route, 'weekly', 0.7, parseSafeDate(cms.updated_at || cms.created_at));
      }

      for (const prod of products) {
        if (!prod.id) continue;
        const slugPath = `/buyer/product/${toProductSlug(prod.title, prod.id)}`;
        pushEntry(slugPath, 'daily', 0.8, parseSafeDate(prod.updated_at || prod.created_at));
      }
    }
  } catch {
    // Graceful fallback: return static public routes if backend is unreachable during build
  }

  return entries;
}
// Gemini-B3_2026-12-20 END
