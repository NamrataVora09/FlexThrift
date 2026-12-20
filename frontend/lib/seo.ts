// Gemini-B3_2026-12-20 START
const DEFAULT_SITE_URL = 'https://flexthrift.in';

export function getApiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8080/api/v1').replace(/\/$/, '');
}

export function getSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (configured && configured.trim()) {
    return configured.trim().replace(/\/$/, '');
  }
  const candidates = [process.env.NEXT_PUBLIC_BACKEND_URL, process.env.NEXT_PUBLIC_API_URL];
  for (const raw of candidates) {
    if (
      raw &&
      raw.trim() &&
      !raw.includes('localhost') &&
      !raw.includes('127.0.0.1') &&
      !raw.includes('192.168.')
    ) {
      return raw.trim().replace(/\/api.*$/, '').replace(/\/$/, '');
    }
  }
  return DEFAULT_SITE_URL;
}

export function getBackendUrl(): string {
  return (process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8080').replace(/\/$/, '');
}

export function toProductSlug(title: string, id: number | string): string {
  const slug = (title || 'product')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return `${slug || 'product'}-${id}`;
}

export function resolveProductImageUrl(path?: string | null): string | undefined {
  if (!path) return undefined;
  const trimmed = path.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
  const backendUrl = getBackendUrl();
  if (trimmed.startsWith('/')) return `${backendUrl}${trimmed}`;
  if (trimmed.startsWith('uploads/')) return `${backendUrl}/${trimmed}`;
  return `${backendUrl}/uploads/products/${trimmed}`;
}

export const PRIVATE_ROUTE_PREFIXES = [
  '/admin',
  '/superadmin',
  '/seller',
  '/delivery',
  '/cart',
  '/checkout',
  '/chat',
  '/messages',
  '/wishlist',
  '/verify-otp',
  '/forgot-password',
] as const;

export function isPrivateSeoRoute(route?: string | null): boolean {
  if (!route) return false;
  const normalized = route.trim().toLowerCase();
  if (!normalized) return false;
  // Only /buyer/browse and /buyer/product/* are public under /buyer/*;
  // /buyer/cart, /buyer/checkout, /buyer/chat, /buyer/dashboard, etc. are private.
  if (normalized === '/buyer' || normalized.startsWith('/buyer/')) {
    const isPublicBuyer =
      normalized === '/buyer/browse' ||
      normalized.startsWith('/buyer/browse/') ||
      normalized === '/buyer/product' ||
      normalized.startsWith('/buyer/product/');
    return !isPublicBuyer;
  }
  return PRIVATE_ROUTE_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`)
  );
}
// Gemini-B3_2026-12-20 END
