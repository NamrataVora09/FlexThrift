import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ProductDetailClient from './ProductDetailClient';
// Gemini-B5_2026-12-20
import { getApiBaseUrl, getSiteUrl, resolveProductImageUrl, toProductSlug } from '@/lib/seo';

// --- ISR: Revalidate every 0 seconds (Disable cache for testing) ---
export const revalidate = 0;

// Gemini-B5_2026-12-20 START
// OLD CODE — retained for reference
// const API_BASE = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api/v1').replace(/\/$/, '');
const API_BASE = getApiBaseUrl();
// Gemini-B5_2026-12-20 END

interface ProductData {
  product: {
    id: number;
    product_number?: string;
    title: string;
    description: string;
    listing_type: string;
    original_price: string;
    selling_price: string;
    price?: string;
    rental_cost: string;
    rental_deposit: string;
    brand: string;
    brand_name?: string;
    size?: string;
    color?: string;
    used_times?: string;
    times_used?: string;
    condition_description: string;
    category?: string;
    category_id?: string;
    gender?: string;
    gender_ids?: string;
    specifications?: string;
    has_bill?: number;
    views_count?: number;
    seller_name: string;
    seller_email: string;
    seller_mobile: string;
    seller_rating_avg: string;
    seller_rating_count: string;
    status: string;
    seller_id?: number;
    orignal_brand?: string;
    seller_brand?: string;
  };
  images: { id: number; image_path: string }[];
  min_rental_days?: number;
}

// Extract numeric ID from slug (e.g. "ssas-1" → "1", "1" → "1")
function extractId(slug: string): string {
  const match = slug.match(/-(\d+)$/);
  if (match) return match[1];
  return slug.replace(/\D/g, '') || slug;
}

interface SimilarProduct {
  id: number;
  title: string;
  listing_type: string;
  original_price: string;
  selling_price: string;
  price?: string;
  rental_cost: string;
  brand_name?: string;
  seller_name: string;
  seller_rating_avg: string;
  image?: string;
  category?: string;
  orignal_brand?: string;
  seller_brand?: string;
}

async function getProduct(slug: string): Promise<ProductData | null> {
  try {
    const id = extractId(slug);
    const res = await fetch(`${API_BASE}/product/${id}`, {
      cache: 'no-store'
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (json.success && json.data) return json.data;
    return null;
  } catch {
    return null;
  }
}

async function getSimilarProducts(slug: string): Promise<SimilarProduct[]> {
  try {
    const id = extractId(slug);
    const res = await fetch(`${API_BASE}/product/${id}/similar`, {
      cache: 'no-store'
    });
    if (!res.ok) return [];
    const json = await res.json();
    if (json.success && json.data) return json.data;
    return [];
  } catch {
    return [];
  }
}

// Dynamic metadata for SEO — generated at build/revalidation time
export async function generateMetadata({
  params,
}: {
  params: { id: string };
}): Promise<Metadata> {
  const data = await getProduct(params.id);
  if (!data) {
    // Gemini-B3_2026-12-20 START
    // OLD CODE — retained for reference
    // return { title: 'Product Not Found — FlexMarket' };
    return { title: 'Product Not Found — FlexThrift' };
    // Gemini-B3_2026-12-20 END
  }
  const p = data.product;
  const price =
    p.listing_type === 'sell'
      ? p.selling_price || p.price || p.original_price
      : p.rental_cost;
  // Gemini-B5_2026-12-20 START
  // OLD CODE — retained for reference
  // return {
  //   title: `${p.title} — FlexMarket`,
  //   description: `${p.listing_type === 'sell' ? 'Buy' : 'Rent'} ${p.title} for ₹${price}. ${p.description?.slice(0, 150) || ''}`,
  //   openGraph: {
  //     title: p.title,
  //     description: p.description?.slice(0, 200) || '',
  //     type: 'website',
  //   },
  // };
  const canonicalUrl = `${getSiteUrl()}/buyer/product/${toProductSlug(p.title, p.id)}`;
  const primaryImageUrl = resolveProductImageUrl(data.images?.[0]?.image_path);
  return {
    title: `${p.title} — FlexThrift`,
    description: `${p.listing_type === 'sell' ? 'Buy' : 'Rent'} ${p.title} for ₹${price}. ${p.description?.slice(0, 150) || ''}`,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: p.title,
      description: p.description?.slice(0, 200) || '',
      url: canonicalUrl,
      type: 'website',
      ...(primaryImageUrl ? { images: [{ url: primaryImageUrl, alt: p.title }] } : {}),
    },
  };
  // Gemini-B5_2026-12-20 END
}

// Generate static params for known products (optional — for full SSG + ISR)
function toSlug(title: string, id: number): string {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  return `${slug}-${id}`;
}

export async function generateStaticParams() {
  try {
    const res = await fetch(`${API_BASE}/browse?page=1`, {
      next: { revalidate: 120 },
    });
    const json = await res.json();
    if (json.success && json.data?.products) {
      return json.data.products.map((p: { id: number; title: string }) => ({
        id: toSlug(p.title, p.id),
      }));
    }
  } catch {
    // Fallback: no pre-generated pages, all will be ISR on-demand
  }
  return [];
}

// Server Component — fetches data at build time, revalidates via ISR
export default async function ProductPage({
  params,
}: {
  params: { id: string };
}) {
  const [data, similarProducts] = await Promise.all([
    getProduct(params.id),
    getSimilarProducts(params.id),
  ]);

  if (!data) {
    notFound();
  }

  // Gemini-B5_2026-12-20 START
  // OLD CODE — retained for reference
  // return <ProductDetailClient product={data.product} images={data.images} similarProducts={similarProducts} minRentalDays={data.min_rental_days} />;
  const p = data.product;
  const canonicalUrl = `${getSiteUrl()}/buyer/product/${toProductSlug(p.title, p.id)}`;
  const rawPrice =
    p.listing_type === 'sell'
      ? p.selling_price || p.price || p.original_price
      : p.rental_cost;
  const numericPrice = Number(rawPrice);
  const imageUrls = (data.images || [])
    .map((img) => resolveProductImageUrl(img.image_path))
    .filter((url): url is string => Boolean(url));
  const brandName = p.orignal_brand || p.seller_brand || p.brand_name || p.brand;
  const usedCount = Number(p.used_times || p.times_used || 0);

  const productJsonLd: Record<string, any> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.title,
    description: p.description?.slice(0, 500) || p.title,
    sku: p.product_number || String(p.id),
    ...(imageUrls.length > 0 ? { image: imageUrls } : {}),
    ...(brandName ? { brand: { '@type': 'Brand', name: brandName } } : {}),
    offers: {
      '@type': 'Offer',
      url: canonicalUrl,
      priceCurrency: 'INR',
      price: Number.isFinite(numericPrice) && numericPrice > 0 ? String(numericPrice) : '0',
      availability:
        p.status === 'approved'
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
      itemCondition:
        usedCount > 0
          ? 'https://schema.org/UsedCondition'
          : 'https://schema.org/NewCondition',
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(productJsonLd).replace(/</g, '\\u003c'),
        }}
      />
      <ProductDetailClient product={data.product} images={data.images} similarProducts={similarProducts} minRentalDays={data.min_rental_days} />
    </>
  );
  // Gemini-B5_2026-12-20 END
}
