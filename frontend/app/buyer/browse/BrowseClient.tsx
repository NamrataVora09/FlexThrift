'use client';

import { useEffect, useState, useRef, useCallback, useMemo, Fragment } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { showToast } from '@/lib/toast';
import { addToCart } from '@/lib/cart';
import { addToWishlist, removeFromWishlist } from '@/lib/wishlist';
import LandingNavbar from '@/components/layout/LandingNavbar';
import Footer from '@/components/layout/Footer';
import AdBanner, { VideoAdPlayer } from '@/components/shared/AdBanner';
import { api } from '@/lib/api';
// Gemini-B5_2026-12-20 START
// OLD CODE — retained for reference (moved to server generateMetadata in page.tsx)
// import SeoManager from '@/components/shared/SeoManager';
// Gemini-B5_2026-12-20 END

interface Product {
  id: number;
  title: string;
  listing_type: string;
  original_price: string;
  selling_price?: string;
  rental_cost?: string;
  price?: string;
  seller_name: string;
  seller_rating_avg?: string;
  seller_rating_count?: number;
  image?: string;
  primary_image?: string;
  images?: string | string[];
  brand_name?: string;
  brand?: string;
  category?: string;
  gender?: string;
  status: string;
  orignal_brand?: string;
  seller_brand?: string;
  // Gemini-F7_2026-12-25
  display_tier?: 'top_pick' | 'premium' | 'choosen' | null;
}

interface ListingType {
  id: number;
  type_name: string;
  field_config?: string | null;
}

// ── Taxonomy interfaces (from /api/v1/taxonomy) ──────────────────────────────
interface TaxonomyProductType {
  id: number;
  listing_type_id: number;
  name: string;
  field_config?: string | null;
}

interface TaxonomyCategory {
  id: number;
  product_type_id: number | null;
  product_type_ids: string | null;   // JSON array string e.g. '["8","9"]'
  category_name?: string;
  name?: string;
  field_config?: string | null;
  applies_to?: string | null;
}

interface TaxonomySubCategory {
  id: number;
  category_id: number | null;
  category_ids: string | null;       // JSON array string e.g. '["7"]'
  name: string;
  field_config?: string | null;
  applies_to?: string | null;
}

interface TaxonomyData {
  listing_types: ListingType[];
  product_types: TaxonomyProductType[];
  categories: TaxonomyCategory[];
  sub_categories: TaxonomySubCategory[];
  attributes?: any[];
}

interface FilterOptions {
  categories: Array<{ id: number; name: string; field_config?: string }>;
  sub_categories: Array<{ id: number; name: string; category_id: number; field_config?: string }>;
  brands: Array<{ id: number; brand_name: string }>;
  original_brands: Array<{ id: number; brand_name: string }>;
  colors: Array<{ id: number; name: string }>;
  genders: Array<{ id: number; name: string }>;
  sizes: string[];
  price_range: { min_price: number; max_price: number };
  // Gemini-F1_2026-11-28 START
  deal_types?: Array<{ value: string; label: string }>;
  locations?: {
    states: string[];
    state_cities: Record<string, string[]>;
  };
  // Gemini-F1_2026-11-28 END
  // Gemini-B6_2026-12-20
  spec_ranges?: Record<string, { min: number; max: number; data_min?: number | null; data_max?: number | null }>;
}

interface DynamicAttribute {
  name: string;
  type: string;
  options?: string[] | string;
  required?: boolean;
  // Gemini-B6_2026-12-20 START
  min_value?: number | null;
  max_value?: number | null;
  // Gemini-B6_2026-12-20 END
}

// Gemini-B6_2026-12-20
type SpecFilterValue = string[] | { min?: string; max?: string } | { text: string };

interface BrowseData {
  products: Product[];
  categories: Array<{ id: number; name: string }>;
  pagination: { page: number; total: number; total_pages: number };
  filter_options?: FilterOptions;
}

interface ActiveFilters {
  // Gemini-F1_2026-11-28 START
  dealTypes: string[];
  states: string[];
  cities: string[];
  // Gemini-F1_2026-11-28 END
  minPrice: string;
  maxPrice: string;
  productTypeIds: string[];   // product_types.id values (e.g. Shirt, Jeans)
  categoryIds: string[];
  subCategoryIds: string[];
  brandIds: string[];
  originalBrandIds: string[];
  colors: string[];
  sizes: string[];
  genders: string[];
  condition: string;
  // Gemini-B6_2026-12-20 START
  // OLD CODE — retained for reference
  // specs: Record<string, string[]>;
  specs: Record<string, SpecFilterValue>;
  // Gemini-B6_2026-12-20 END
}

const BACKEND_URL = (process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8080').replace(/\/$/, '');
const API_BASE = (process.env.NEXT_PUBLIC_API_URL || `${BACKEND_URL}/api/v1`).replace(/\/$/, '');

// Returns Authorization header if logged in, otherwise empty object
function getAuthHeaders(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  const token = localStorage.getItem('flex_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// Gemini-F1_2026-11-28 START
// const emptyFilters: ActiveFilters = {
//   minPrice: '', maxPrice: '', productTypeIds: [], categoryIds: [], subCategoryIds: [],
//   brandIds: [], originalBrandIds: [], colors: [], sizes: [], genders: [], condition: '', specs: {},
// };
const emptyFilters: ActiveFilters = {
  dealTypes: [], states: [], cities: [],
  minPrice: '', maxPrice: '', productTypeIds: [], categoryIds: [], subCategoryIds: [],
  brandIds: [], originalBrandIds: [], colors: [], sizes: [], genders: [], condition: '', specs: {},
};
// Gemini-F1_2026-11-28 END

// Parse a JSON-array string stored in DB (e.g. '["8","9"]') → string[]
function parseTaxIds(val: string | null | undefined): string[] {
  if (!val) return [];
  try { const p = JSON.parse(val); return Array.isArray(p) ? p.map(String) : []; } catch { return []; }
}

function filtersFromParams(sp: URLSearchParams): ActiveFilters {
  const getArr = (key: string) => {
    const val = sp.get(key) || sp.get(key + '_id');
    return val ? val.split(',').filter(Boolean) : [];
  };
  // Gemini-F1_2026-11-28 START
  const rawDealTypes = (sp.get('deal_type') || '')
    .split(',')
    .map(v => v.trim().toLowerCase())
    .filter(v => v === 'sell' || v === 'rent');
  const rawLt = (sp.get('listing_type') || '').trim().toLowerCase();
  const dealTypes = rawDealTypes.length > 0
    ? Array.from(new Set(rawDealTypes))
    : ((rawLt === 'sell' || rawLt === 'rent') ? [rawLt] : []);
  // return {
  //   minPrice: sp.get('min_price') || '',
  //   maxPrice: sp.get('max_price') || '',
  //   productTypeIds: (sp.get('product_type_id') || '').split(',').filter(Boolean),
  //   categoryIds: getArr('category'),
  //   subCategoryIds: getArr('sub_category'),
  //   brandIds: getArr('brand'),
  //   originalBrandIds: getArr('original_brand'),
  //   colors: getArr('color'),
  //   sizes: getArr('size'),
  //   genders: getArr('gender'),
  //   condition: sp.get('condition') || '',
  //   specs: (() => { try { return JSON.parse(sp.get('specs') || '{}'); } catch { return {}; } })(),
  // };
  return {
    dealTypes,
    states: getArr('state'),
    cities: getArr('city'),
    minPrice: sp.get('min_price') || '',
    maxPrice: sp.get('max_price') || '',
    productTypeIds: (sp.get('product_type_id') || '').split(',').filter(Boolean),
    categoryIds: getArr('category'),
    subCategoryIds: getArr('sub_category'),
    brandIds: getArr('brand'),
    originalBrandIds: getArr('original_brand'),
    colors: getArr('color'),
    sizes: getArr('size'),
    genders: getArr('gender'),
    condition: sp.get('condition') || '',
    specs: (() => { try { return JSON.parse(sp.get('specs') || '{}'); } catch { return {}; } })(),
  };
  // Gemini-F1_2026-11-28 END
}

function getProductPrice(p: Product): number {
  return Number(p.listing_type === 'sell'
    ? (p.selling_price || p.price || p.original_price || 0)
    : (p.rental_cost || p.price || 0));
}

export default function BrowsePage() {
  const { user, isAuthenticated } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [data, setData] = useState<BrowseData | null>(null);
  const [listingTypes, setListingTypes] = useState<ListingType[]>([]);
  const [taxonomy, setTaxonomy] = useState<TaxonomyData | null>(null);
  const taxonomyRef = useRef<TaxonomyData | null>(null);

  const [search, setSearch] = useState(searchParams.get('search') || '');
  // Gemini-F1_2026-11-28 START
  // const [activeType, setActiveType] = useState(searchParams.get('listing_type') || '');
  const [activeType, setActiveType] = useState(() => {
    const lt = searchParams.get('listing_type') || '';
    return ['sell', 'rent'].includes(lt.toLowerCase()) ? '' : lt;
  });
  // Gemini-F1_2026-11-28 END
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [cartUpdated, setCartUpdated] = useState(0);
  const [wishlist, setWishlist] = useState<(number | string)[]>(() => {
    try {
      const items = JSON.parse(localStorage.getItem('flex_wishlist') || '[]');
      return items.map((item: any) => typeof item === 'object' && item !== null ? item.id : item);
    } catch {
      return [];
    }
  });
  const [suggestions, setSuggestions] = useState<Product[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [sortBy, setSortBy] = useState('featured');
  const suggestTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  const [showFilters, setShowFilters] = useState(false);
  const [filterOptions, setFilterOptions] = useState<FilterOptions | null>(null);
  const [filters, setFilters] = useState<ActiveFilters>(() => filtersFromParams(searchParams as unknown as URLSearchParams));
  const [priceInput, setPriceInput] = useState({ min: filters.minPrice, max: filters.maxPrice });

  // In-Feed ad pre-fetched independently
  const [infeedAd, setInfeedAd] = useState<{id:number;title:string;short_description:string;media_path:string;media_type:string;ad_type:string;target_url?:string} | null>(null);
  useEffect(() => {
    api.get<any[]>('/shared/advertisements?position=rows&page=browse').then(res => {
      if (res.success && res.data && res.data.length > 0) {
        setInfeedAd(res.data[Math.floor(Math.random() * res.data.length)]);
      }
    }).catch(() => {});
  }, []);
  const [dynamicAttrs, setDynamicAttrs] = useState<DynamicAttribute[]>([]);
  const [modalConfig, setModalConfig] = useState<{
    // Gemini-F1_2026-11-28 START
    // type: 'brand' | 'color' | 'spec' | 'category' | 'productType' | 'subCategory' | 'size' | 'gender';
    type: 'brand' | 'color' | 'spec' | 'category' | 'productType' | 'subCategory' | 'size' | 'gender' | 'state' | 'city';
    // Gemini-F1_2026-11-28 END
    title: string;
    items: Array<{ id: string | number; name: string }>;
    selectedIds: string[];
    specKey?: string;
  } | null>(null);

  // Keep taxonomy ref in sync for use inside load()
  useEffect(() => { taxonomyRef.current = taxonomy; }, [taxonomy]);

  const fuzzyMatch = (text: string, query: string): number => {
    const t = text.toLowerCase();
    const q = query.toLowerCase();
    if (t.includes(q)) return 100;
    let score = 0, qi = 0;
    for (let i = 0; i < t.length && qi < q.length; i++) {
      if (t[i] === q[qi]) { score += 10; qi++; }
    }
    return qi === q.length ? score : 0;
  };

  const fetchSuggestions = useCallback((query: string) => {
    if (suggestTimer.current) clearTimeout(suggestTimer.current);
    if (!query || query.length < 2) { setSuggestions([]); setShowSuggestions(false); return; }
    suggestTimer.current = setTimeout(() => {
      setSuggestLoading(true);
      fetch(`${API_BASE}/browse?search=${encodeURIComponent(query)}&page=1`, { headers: getAuthHeaders() })
        .then(r => r.json())
        .then(res => {
          if (res.success && res.data?.products) {
            const scored = res.data.products
              .map((p: Product) => ({ ...p, _score: Math.max(fuzzyMatch(p.title, query), fuzzyMatch(p.brand_name || '', query)) }))
              .filter((p: Product & { _score: number }) => p._score > 0)
              .sort((a: { _score: number }, b: { _score: number }) => b._score - a._score)
              .slice(0, 6);
            setSuggestions(scored);
            setShowSuggestions(scored.length > 0);
          }
          setSuggestLoading(false);
        })
        .catch(() => setSuggestLoading(false));
    }, 300);
  }, []);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) setShowSuggestions(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  // Fetch listing types
  useEffect(() => {
    fetch(`${API_BASE}/listing-types`)
      .then(r => r.json())
      .then(res => { if (res.success && res.data) setListingTypes(res.data); })
      .catch(() => { });
  }, []);

  // Fetch full taxonomy (listing_types, product_types, categories, sub_categories)
  useEffect(() => {
    fetch(`${API_BASE}/taxonomy`)
      .then(r => r.json())
      .then(res => { if (res.success && res.data) setTaxonomy(res.data); })
      .catch(() => { });
  }, []);

  useEffect(() => {
    if (isAuthenticated && user) {
      // Allow sellers to browse but they cannot make offers
      // No redirect needed - sellers can view the marketplace
    }
  }, [isAuthenticated, user, router]);

  // ── Cascade: derive visible options from taxonomy ─────────────────────────

  // The listing type object matching the current URL active type
  const selectedListingType = useMemo(
    () => listingTypes.find(lt => lt.type_name.toLowerCase() === activeType.toLowerCase()) ?? null,
    [listingTypes, activeType]
  );

  // Product types filtered by selected listing type (only shown after listing type is chosen)
  const visibleProductTypes = useMemo(() => {
    if (!taxonomy?.product_types?.length) return [];
    // Only show product types when a listing type is actively selected
    if (!selectedListingType) return taxonomy.product_types;
    return taxonomy.product_types.filter(pt => pt.listing_type_id === selectedListingType.id);
  }, [taxonomy, selectedListingType]);

  // Categories from taxonomy, filtered by selected product type IDs.
  // Returns [] when taxonomy not loaded — sidebarCategories falls back to filterOptions.
  const visibleCategories = useMemo(() => {
    if (!taxonomy?.categories?.length) return [];

    // Product type(s) selected → show only matching categories
    if (filters.productTypeIds.length > 0) {
      const ptIdSet = new Set(filters.productTypeIds);
      return taxonomy.categories.filter(cat => {
        const ids = [
          cat.product_type_id != null ? String(cat.product_type_id) : null,
          ...parseTaxIds(cat.product_type_ids),
        ].filter(Boolean) as string[];
        // If category has no product_type link, show it regardless
        return ids.length === 0 || ids.some(id => ptIdSet.has(id));
      });
    }

    // Listing type selected but no product type yet → scope by listing type's product types
    if (selectedListingType && visibleProductTypes.length > 0) {
      const ptIdSet = new Set(visibleProductTypes.map(pt => String(pt.id)));
      return taxonomy.categories.filter(cat => {
        const ids = [
          cat.product_type_id != null ? String(cat.product_type_id) : null,
          ...parseTaxIds(cat.product_type_ids),
        ].filter(Boolean) as string[];
        return ids.length === 0 || ids.some(id => ptIdSet.has(id));
      });
    }

    // Nothing selected → return all taxonomy categories
    return taxonomy.categories;
  }, [taxonomy, filters.productTypeIds, selectedListingType, visibleProductTypes]);

  // Sub-categories filtered by selected category IDs
  const visibleSubCategories = useMemo(() => {
    if (!taxonomy?.sub_categories?.length) return [];
    if (filters.categoryIds.length === 0) return [];
    const catIdSet = new Set(filters.categoryIds);
    return taxonomy.sub_categories.filter(sub => {
      const ids = [
        sub.category_id != null ? String(sub.category_id) : null,
        ...parseTaxIds(sub.category_ids),
      ].filter(Boolean) as string[];
      return ids.some(id => catIdSet.has(id));
    });
  }, [taxonomy, filters.categoryIds]);

  // Sidebar categories:
  // - Product type selected + taxonomy loaded  → strict taxonomy cascade (Phone = empty if not linked)
  // - All other cases                          → filterOptions.categories (from browse API, always present)
  //   scoped by taxonomy when possible so listing-type context is respected
  const sidebarCategories = useMemo(() => {
    // Case 1: product type selected + taxonomy ready → use only taxonomy-mapped categories
    if (filters.productTypeIds.length > 0 && taxonomy?.categories?.length) {
      return visibleCategories
        .map(c => ({ id: c.id, name: c.name || c.category_name || '', field_config: c.field_config ?? undefined }))
        .filter(c => c.name);
    }

    // Case 2: filterOptions available (from browse API) — primary reliable source
    if (filterOptions?.categories?.length) {
      // If taxonomy is also loaded and has scoped categories, intersect for relevance
      if (taxonomy?.categories?.length && visibleCategories.length > 0) {
        const visibleIds = new Set(visibleCategories.map(c => c.id));
        const scoped = filterOptions.categories.filter(c => visibleIds.has(c.id));
        if (scoped.length > 0) return scoped.map(c => ({ id: c.id, name: c.name, field_config: c.field_config }));
      }
      return filterOptions.categories.map(c => ({ id: c.id, name: c.name, field_config: c.field_config }));
    }

    // Case 3: Only taxonomy available (filterOptions still loading)
    return visibleCategories
      .map(c => ({ id: c.id, name: (c as any).name || c.category_name || '', field_config: c.field_config ?? undefined }))
      .filter(c => c.name);
  }, [visibleCategories, taxonomy, filterOptions, filters.productTypeIds]);

  const sidebarSubCategories = useMemo(() => {
    if (visibleSubCategories.length > 0) {
      return visibleSubCategories.map(s => ({
        id: s.id,
        name: (s as any).name || '',
        field_config: s.field_config ?? undefined,
      })).filter(s => s.name);
    }
    // Fallback: sub_categories from browse API filtered by selected categories
    if (filters.categoryIds.length > 0 && filterOptions?.sub_categories?.length) {
      return filterOptions.sub_categories
        .filter(s => filters.categoryIds.includes(String(s.category_id)))
        .map(s => ({ id: s.id, name: s.name, field_config: s.field_config }));
    }
    return [];
  }, [visibleSubCategories, filterOptions, filters.categoryIds]);

  // ── Dynamic attributes from taxonomy.attributes ──
  useEffect(() => {
    if (!taxonomy || !taxonomy.attributes) { setDynamicAttrs([]); return; }

    const activeSubCatIds = filters.subCategoryIds.map(String);
    const activeCatIds = filters.categoryIds.map(String);
    const selectedListingTypeId = selectedListingType ? String(selectedListingType.id) : null;

    const filteredAttrs = taxonomy.attributes.filter((attr: any) => {
      const assignments = attr.entity_ids ? attr.entity_ids.map(String) : [];
      
      // If we have selected a sub-category:
      if (activeSubCatIds.length > 0) {
        return assignments.some((id: string) => activeSubCatIds.includes(id));
      }
      
      // If we have selected a category:
      if (activeCatIds.length > 0) {
        return assignments.some((id: string) => activeCatIds.includes(id));
      }
      
      // If we have selected a listing type:
      if (selectedListingTypeId) {
        return assignments.some((id: string) => id === selectedListingTypeId);
      }
      
      // Default: show all attributes
      return true;
    });

    // Gemini-B6_2026-12-20 START
    // OLD CODE — retained for reference
    // const mapped: DynamicAttribute[] = filteredAttrs.map((attr: any) => ({
    //   name: attr.name,
    //   type: attr.type || 'picklist',
    //   options: attr.allowed_values || []
    // }));
    const mapped: DynamicAttribute[] = filteredAttrs.map((attr: any) => ({
      name: attr.name,
      type: attr.type || 'picklist',
      options: attr.allowed_values || [],
      min_value: attr.min_value !== null && attr.min_value !== undefined ? Number(attr.min_value) : null,
      max_value: attr.max_value !== null && attr.max_value !== undefined ? Number(attr.max_value) : null,
    }));
    // Gemini-B6_2026-12-20 END

    setDynamicAttrs(mapped);
  }, [filters.subCategoryIds, filters.categoryIds, selectedListingType, taxonomy]);

  // ── URL building ──────────────────────────────────────────────────────────
  const buildUrl = (type: string, s: string, f: ActiveFilters): string => {
    const p = new URLSearchParams();
    if (type) p.set('listing_type', type);
    if (s) p.set('search', s);
    // Gemini-F1_2026-11-28 START
    if (f.dealTypes.length) p.set('deal_type', f.dealTypes.join(','));
    if (f.states.length) p.set('state', f.states.join(','));
    if (f.cities.length) p.set('city', f.cities.join(','));
    // Gemini-F1_2026-11-28 END
    if (f.minPrice) p.set('min_price', f.minPrice);
    if (f.maxPrice) p.set('max_price', f.maxPrice);
    if (f.productTypeIds.length) p.set('product_type_id', f.productTypeIds.join(','));
    if (f.categoryIds.length) p.set('category_id', f.categoryIds.join(','));
    if (f.subCategoryIds.length) p.set('sub_category_id', f.subCategoryIds.join(','));
    if (f.brandIds.length) p.set('brand_id', f.brandIds.join(','));
    if (f.originalBrandIds.length) p.set('original_brand_id', f.originalBrandIds.join(','));
    if (f.colors.length) p.set('color', f.colors.join(','));
    if (f.sizes.length) p.set('size', f.sizes.join(','));
    if (f.genders.length) p.set('gender', f.genders.join(','));
    if (f.condition) p.set('condition', f.condition);
    const specsStr = JSON.stringify(f.specs);
    if (specsStr !== '{}') p.set('specs', specsStr);
    const qs = p.toString();
    return `/buyer/browse${qs ? `?${qs}` : ''}`;
  };

  // ── API load: translate product_type_id → category_id for browse API ──────
  const load = (p: number, sp: URLSearchParams) => {
    setLoading(true);
    const apiParams = new URLSearchParams(sp.toString());
    apiParams.set('page', String(p));

    // Translate product_type_id for the browse API
    const ptIds = (sp.get('product_type_id') || '').split(',').filter(Boolean);
    if (ptIds.length > 0) {
      const ptIdSet = new Set(ptIds);

      if (!sp.get('category_id') && taxonomyRef.current) {
        // Try to derive category_ids from the taxonomy relationship
        const derivedCatIds = taxonomyRef.current.categories
          .filter(cat => {
            const ids = [
              cat.product_type_id != null ? String(cat.product_type_id) : null,
              ...parseTaxIds(cat.product_type_ids),
            ].filter(Boolean) as string[];
            return ids.some(id => ptIdSet.has(id));
          })
          .map(c => String(c.id));

        if (derivedCatIds.length > 0) {
          // Translation succeeded — use category_id, drop the product_type_id
          apiParams.set('category_id', derivedCatIds.join(','));
          apiParams.delete('product_type_id');
        } else {
          // No category link found — send product_type name AND keep product_type_id
          // so the backend can use whichever it supports
          const ptNames = taxonomyRef.current.product_types
            .filter(pt => ptIdSet.has(String(pt.id)))
            .map(pt => pt.name);
          if (ptNames.length > 0) {
            apiParams.set('product_type', ptNames.join(','));
          }
          // product_type_id stays in apiParams for direct backend filtering
        }
      }
      // If taxonomy not loaded yet, product_type_id stays in params as-is
    }

    fetch(`${API_BASE}/browse?${apiParams}`, { headers: getAuthHeaders() })
      .then(r => r.json())
      .then(res => {
        if (res.success && res.data) {
          setData(res.data);
          if (res.data.filter_options) setFilterOptions(res.data.filter_options);
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  };

  useEffect(() => {
    const s = searchParams.get('search') || '';
    // Gemini-F1_2026-11-28 START
    // const t = searchParams.get('listing_type') || '';
    const rawLt = searchParams.get('listing_type') || '';
    const t = ['sell', 'rent'].includes(rawLt.toLowerCase()) ? '' : rawLt;
    // Gemini-F1_2026-11-28 END
    const f = filtersFromParams(searchParams as unknown as URLSearchParams);
    setSearch(s);
    setActiveType(t);
    setFilters(f);
    setPriceInput({ min: f.minPrice, max: f.maxPrice });
    load(page, new URLSearchParams(searchParams.toString()));
  }, [searchParams, page]);

  // When taxonomy loads after initial render and product_type_id is in the URL,
  // re-run load so the translation to category_id can succeed.
  useEffect(() => {
    if (!taxonomy) return;
    const ptIds = (searchParams.get('product_type_id') || '').split(',').filter(Boolean);
    if (ptIds.length > 0) {
      load(page, new URLSearchParams(searchParams.toString()));
    }
  }, [taxonomy]); // eslint-disable-line react-hooks/exhaustive-deps

  const navigate = (type: string, s: string, f: ActiveFilters) => {
    router.push(buildUrl(type, s, f), { scroll: false });
  };

  const handleSearch = (e: React.FormEvent) => { e.preventDefault(); setPage(1); navigate(activeType, search, filters); };

  // Selecting a Listing Type resets the whole cascade below it
  const handleTypeClick = (type: string) => {
    setActiveType(type);
    setPage(1);
    const newFilters = { ...filters, productTypeIds: [], categoryIds: [], subCategoryIds: [], specs: {} };
    setFilters(newFilters);
    navigate(type, search, newFilters);
  };

  const setFilter = (key: keyof Omit<ActiveFilters, 'specs'>, val: string) => {
    setFilters(prev => {
      const current = prev[key];
      let updated: any;
      if (Array.isArray(current)) {
        updated = current.includes(val) ? current.filter(x => x !== val) : [...current, val];
      } else {
        updated = val;
      }
      const next = { ...prev, [key]: updated };
      // Cascade: selecting a parent level clears children
      if (key === 'productTypeIds') { next.categoryIds = []; next.subCategoryIds = []; next.specs = {}; }
      if (key === 'categoryIds') { next.subCategoryIds = []; next.specs = {}; }
      if (key === 'subCategoryIds') { next.specs = {}; }
      // Gemini-F1_2026-11-28 START
      if (key === 'states' && Array.isArray(next.states) && next.states.length > 0 && filterOptions?.locations?.state_cities) {
        const allowed = new Set<string>();
        next.states.forEach((st) => {
          const list = filterOptions.locations?.state_cities?.[st] || [];
          list.forEach((ct) => allowed.add(ct.toLowerCase()));
        });
        next.cities = next.cities.filter((ct) => allowed.has(ct.toLowerCase()));
      }
      // Gemini-F1_2026-11-28 END
      setPage(1);
      navigate(activeType, search, next);
      return next;
    });
  };

  const setSpecFilter = (attrName: string, val: string) => {
    setFilters(prev => {
      // Gemini-B6_2026-12-20 START
      // OLD CODE — retained for reference
      // const current = prev.specs[attrName] || [];
      // const updated = current.includes(val) ? current.filter(x => x !== val) : [...current, val];
      const rawCurrent = prev.specs[attrName];
      const current = Array.isArray(rawCurrent) ? rawCurrent : [];
      const updated = current.includes(val) ? current.filter(x => x !== val) : [...current, val];
      // Gemini-B6_2026-12-20 END
      const next = { ...prev, specs: { ...prev.specs, [attrName]: updated } };
      if (updated.length === 0) delete (next.specs as any)[attrName];
      setPage(1);
      navigate(activeType, search, next);
      return next;
    });
  };

  // Gemini-B6_2026-12-20 START
  const setSpecRangeFilter = (attrName: string, minVal: string, maxVal: string) => {
    setFilters(prev => {
      const nextSpecs = { ...prev.specs };
      const cleanMin = minVal.trim();
      const cleanMax = maxVal.trim();
      if (!cleanMin && !cleanMax) {
        delete nextSpecs[attrName];
      } else {
        const rangeObj: { min?: string; max?: string } = {};
        if (cleanMin) rangeObj.min = cleanMin;
        if (cleanMax) rangeObj.max = cleanMax;
        nextSpecs[attrName] = rangeObj;
      }
      const next = { ...prev, specs: nextSpecs };
      setPage(1);
      navigate(activeType, search, next);
      return next;
    });
  };

  const setSpecTextFilter = (attrName: string, val: string) => {
    setFilters(prev => {
      const nextSpecs = { ...prev.specs };
      if (!val.trim()) {
        delete nextSpecs[attrName];
      } else {
        nextSpecs[attrName] = { text: val };
      }
      const next = { ...prev, specs: nextSpecs };
      setPage(1);
      navigate(activeType, search, next);
      return next;
    });
  };
  // Gemini-B6_2026-12-20 END

  const applyPriceFilter = () => {
    const newF = { ...filters, minPrice: priceInput.min, maxPrice: priceInput.max };
    setFilters(newF);
    setPage(1);
    navigate(activeType, search, newF);
  };

  const clearAllFilters = () => {
    setFilters(emptyFilters);
    setPriceInput({ min: '', max: '' });
    setActiveType('');
    setPage(1);
    navigate('', search, emptyFilters);
  };

  const removeFilter = (key: string, val?: string) => {
    setFilters(prev => {
      const next = { ...prev };
      if (key.startsWith('spec:')) {
        const attrName = key.slice(5);
        // Gemini-B6_2026-12-20 START
        // OLD CODE — retained for reference
        // if (val) {
        //   next.specs[attrName] = (next.specs[attrName] || []).filter(x => x !== val);
        //   if (next.specs[attrName].length === 0) delete next.specs[attrName];
        // } else {
        //   delete next.specs[attrName];
        // }
        const curSpec = next.specs[attrName];
        if (val && Array.isArray(curSpec)) {
          const filteredSpec = curSpec.filter(x => x !== val);
          if (filteredSpec.length === 0) delete next.specs[attrName];
          else next.specs[attrName] = filteredSpec;
        } else {
          delete next.specs[attrName];
        }
        // Gemini-B6_2026-12-20 END
      } else if (Array.isArray((next as any)[key])) {
        if (val) {
          (next as any)[key] = ((next as any)[key] as string[]).filter(x => x !== val);
        } else {
          (next as any)[key] = [];
        }
      } else {
        (next as any)[key] = '';
        if (key === 'minPrice' || key === 'maxPrice') setPriceInput(p => ({ ...p, [key === 'minPrice' ? 'min' : 'max']: '' }));
      }
      setPage(1);
      navigate(activeType, search, next);
      return next;
    });
  };

  // ── Active filter chips ───────────────────────────────────────────────────
  const activeChips: { label: string; key: string; val?: string }[] = [];
  // Gemini-F1_2026-11-28 START
  // Gemini-B7_2026-12-25 START
  // OLD CODE — retained for reference
  // filters.dealTypes.forEach(dt => {
  //   activeChips.push({ label: dt === 'sell' ? 'Sell' : 'Rent', key: 'dealTypes', val: dt });
  // });
  filters.dealTypes.forEach(dt => {
    activeChips.push({ label: dt === 'sell' ? 'Buy' : 'Rent', key: 'dealTypes', val: dt });
  });
  // Gemini-B7_2026-12-25 END
  filters.states.forEach(st => {
    activeChips.push({ label: `State: ${st}`, key: 'states', val: st });
  });
  filters.cities.forEach(ct => {
    activeChips.push({ label: `City: ${ct}`, key: 'cities', val: ct });
  });
  // Gemini-F1_2026-11-28 END
  if (filters.minPrice || filters.maxPrice) {
    activeChips.push({ label: `₹${filters.minPrice || '0'} – ₹${filters.maxPrice || '∞'}`, key: 'price' });
  }
  // Product type chips (from taxonomy)
  filters.productTypeIds.forEach(id => {
    const pt = taxonomy?.product_types.find(p => String(p.id) === id);
    if (pt) activeChips.push({ label: pt.name, key: 'productTypeIds', val: id });
  });
  // Category chips (from taxonomy)
  filters.categoryIds.forEach(id => {
    const cat = taxonomy?.categories.find(c => String(c.id) === id);
    if (cat) activeChips.push({ label: cat.name || cat.category_name || '', key: 'categoryIds', val: id });
  });
  // Sub-category chips (from taxonomy)
  filters.subCategoryIds.forEach(id => {
    const sub = taxonomy?.sub_categories.find(s => String(s.id) === id);
    if (sub) activeChips.push({ label: sub.name, key: 'subCategoryIds', val: id });
  });
  if (filterOptions) {
    filters.brandIds.forEach(id => {
      const brand = filterOptions.brands.find(b => String(b.id) === id);
      if (brand) activeChips.push({ label: brand.brand_name, key: 'brandIds', val: id });
    });
    filters.originalBrandIds.forEach(id => {
      const ob = filterOptions.original_brands?.find(b => String(b.id) === id);
      if (ob) activeChips.push({ label: `OB: ${ob.brand_name}`, key: 'originalBrandIds', val: id });
    });
  }
  filters.colors.forEach(c => activeChips.push({ label: c, key: 'colors', val: c }));
  filters.sizes.forEach(s => activeChips.push({ label: `Size: ${s}`, key: 'sizes', val: s }));
  filters.genders.forEach(g => activeChips.push({ label: g, key: 'genders', val: g }));
  if (filters.condition) activeChips.push({ label: filters.condition === 'new' ? 'Brand New' : 'Pre-owned', key: 'condition' });
  // Gemini-B6_2026-12-20 START
  // OLD CODE — retained for reference
  // Object.entries(filters.specs).forEach(([k, vals]) => {
  //   vals.forEach(v => activeChips.push({ label: `${k}: ${v}`, key: `spec:${k}`, val: v }));
  // });
  Object.entries(filters.specs).forEach(([k, rawVal]) => {
    if (Array.isArray(rawVal)) {
      rawVal.forEach(v => activeChips.push({ label: `${k}: ${v}`, key: `spec:${k}`, val: v }));
    } else if (rawVal && typeof rawVal === 'object') {
      if ('text' in rawVal && rawVal.text) {
        activeChips.push({ label: `${k}: ${rawVal.text}`, key: `spec:${k}` });
      } else if ('min' in rawVal || 'max' in rawVal) {
        activeChips.push({ label: `${k}: ${rawVal.min || 'Min'} – ${rawVal.max || 'Max'}`, key: `spec:${k}` });
      }
    }
  });
  // Gemini-B6_2026-12-20 END

  // Listen to wishlist updates to keep browse page in sync
  useEffect(() => {
    const handleUpdate = () => {
      try {
        const items = JSON.parse(localStorage.getItem('flex_wishlist') || '[]');
        setWishlist(items.map((item: any) => typeof item === 'object' && item !== null ? item.id : item));
      } catch {
        setWishlist([]);
      }
    };
    window.addEventListener('wishlist-updated', handleUpdate);
    return () => window.removeEventListener('wishlist-updated', handleUpdate);
  }, []);

  const handleWishlist = (p: Product, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const isCurrentlyWishlisted = wishlist.some(id => Number(id) === Number(p.id));

    if (isCurrentlyWishlisted) {
      removeFromWishlist(p.id);
      setWishlist(prev => prev.filter(id => Number(id) !== Number(p.id)));
    } else {
      const priceVal = getProductPrice(p).toString();
      const imagesArr = parseImages(p);
      const mainImage = imagesArr?.[0] || '';
      addToWishlist({
        id: p.id,
        title: p.title,
        listing_type: p.listing_type,
        price: priceVal,
        image: mainImage,
        seller_name: p.seller_name || 'Seller',
      });
      setWishlist(prev => [...prev, p.id]);
    }
  };

  if (isAuthenticated && user) {
    // Allow sellers to browse but they cannot make offers
    // No render blocking needed - sellers can view the marketplace
  }

  const sortedProducts = useMemo(() => {
    if (!data?.products) return [];
    const prods = [...data.products];
    console.log(prods);
    if (sortBy === 'price_asc') return prods.sort((a, b) => getProductPrice(a) - getProductPrice(b));
    if (sortBy === 'price_desc') return prods.sort((a, b) => getProductPrice(b) - getProductPrice(a));
    if (sortBy === 'newest') return prods.sort((a, b) => b.id - a.id);
    return prods;
  }, [data?.products, sortBy]);

  const isBuyerBlocked = isAuthenticated && user && user.role !== 'super_admin' && Number(user.blocked_buyer) === 1;

  useEffect(() => {
    if (isBuyerBlocked) {
      showToast.error("Your buyer privileges have been restricted by the administrator.");
    }
  }, [isBuyerBlocked]);

  if (isBuyerBlocked) {
    return (
      <>
        {/* Gemini-B5_2026-12-20 */}
        {/* <SeoManager pageKey="browse" /> */}
        <LandingNavbar />
        <div className="container-fluid p-4 p-md-5 d-flex align-items-center justify-content-center animate-fade-in" style={{ minHeight: '80vh', paddingTop: '120px', backgroundColor: '#f9fafb' }}>
          <div className="text-center p-5 shadow-lg" style={{ maxWidth: 500, background: '#fff', borderRadius: 24, border: '1px solid #fee2e2' }}>
            <div className="mb-4" style={{ width: 80, height: 80, background: '#fee2e2', borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
              <i className="bi bi-shield-lock-fill" style={{ fontSize: '2.5rem', color: '#ef4444' }}></i>
            </div>
            <h3 style={{ fontWeight: 800, color: '#1a1a1a', marginBottom: 15, fontFamily: 'Manrope, sans-serif' }}>Buyer Access Restricted</h3>
            <p className="text-muted mb-4" style={{ lineHeight: 1.6, fontSize: '0.95rem' }}>
              Your buyer privileges have been restricted by the administrator. You are currently unable to browse the marketplace or view product listings.
            </p>
            <div className="p-3 mb-4" style={{ background: '#f9fafb', borderRadius: 12, border: '1px solid #f3f4f6', fontSize: '0.9rem' }}>
              <i className="bi bi-info-circle me-2" style={{ color: '#6b7280' }}></i>
              Please contact platform support for more information or to request a review of your account status.
            </div>
            <button
              onClick={() => router.push(user?.role === 'admin' ? '/admin' : (user?.user_type === 'both' && Number(user?.blocked_seller) !== 1 ? '/seller' : '/buyer/dashboard'))}
              className="btn btn-dark w-100 py-3"
              style={{ borderRadius: 12, fontWeight: 700, background: '#000', color: '#fff', border: 'none', transition: 'all 0.2s' }}
            >
              Return to Dashboard
            </button>
          </div>
        </div>
        <Footer />
      </>
    );
  }

  return (
    <>
      {/* Gemini-B5_2026-12-20 */}
      {/* <SeoManager pageKey="browse" /> */}
      <style jsx global>{`
        /* ── Navbar styles (preserved from original) ── */
        :root { --primary-yellow: #ffc63a; --primary-dark: #000; }
        .navbar-main { background: rgba(255,255,255,0.85); backdrop-filter: blur(25px) saturate(180%); -webkit-backdrop-filter: blur(25px) saturate(180%); border-bottom: 1px solid rgba(0,0,0,0.08); padding: 0.7rem 0; z-index: 1050; position: fixed; top: 0; left: 0; right: 0; }
        .navbar-brand-main { font-family: 'Outfit', sans-serif; font-size: 1.8rem; font-weight: 800; color: #000 !important; letter-spacing: -1.5px; position: relative; text-decoration: none; }
        .navbar-brand-main::after { content: '.'; color: var(--primary-yellow); font-size: 2.5rem; line-height: 0; position: absolute; bottom: 8px; }
        .nav-link-main { font-family: 'Inter', sans-serif; font-weight: 700; font-size: 0.95rem; color: #000 !important; padding: 0.5rem 1.4rem !important; transition: 0.3s; position: relative; letter-spacing: -0.2px; text-decoration: none; }
        .nav-link-main:hover { color: var(--primary-yellow) !important; }
        .search-wrapper-hdr { position: relative; width: 380px; margin: 0 30px; }
        .search-input-premium-hdr { background: #f4f4f4; border: 1px solid transparent; border-radius: 14px; padding: 10px 15px 10px 45px; font-size: 0.9rem; font-family: 'Inter', sans-serif; width: 100%; transition: all 0.3s ease; outline: none; }
        .search-input-premium-hdr:focus { background: #fff; border-color: var(--primary-yellow); box-shadow: 0 8px 20px rgba(255,198,58,0.15); }
        .search-icon-fixed-hdr { position: absolute; left: 15px; top: 50%; transform: translateY(-50%); color: #888; font-size: 1.1rem; }
        .user-action-link { font-family: 'Inter', sans-serif; font-weight: 700; font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.5px; color: #000; text-decoration: none; display: flex; align-items: center; gap: 8px; transition: 0.3s; }
        .user-action-link:hover { color: var(--primary-yellow); }
        .user-dropdown { position: relative; }
        .user-dropdown-menu { position: absolute; right: 0; left: auto; top: 100%; min-width: 250px; background: #fff; border-radius: 16px; box-shadow: 0 20px 50px rgba(0,0,0,0.15); padding: 8px; padding-top: 20px; z-index: 1060; animation: ddSlideDown 0.3s ease; }
        @keyframes ddSlideDown { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        .user-dropdown-menu .dd-item { display: flex; align-items: center; gap: 10px; padding: 10px 16px; border-radius: 12px; color: #333; text-decoration: none; font-size: 0.9rem; transition: 0.2s; cursor: pointer; border: none; background: none; width: 100%; text-align: left; }
        .user-dropdown-menu .dd-item:hover { background: #f8f9fa; }
        .user-dropdown-menu .dd-item.text-danger { color: #dc3545 !important; }
        .user-dropdown-menu .dd-header { padding: 16px; border-bottom: 1px solid #f0f0f0; margin-bottom: 8px; }

        /* ── Elite Browse Design ── */
        .em-body { font-family: 'Inter', sans-serif; background: #f6f6f6; color: #2d2f2f; }
        .em-heading { font-family: 'Manrope', sans-serif !important; }

        /* Product card wish button hover */
        .product-card{
        width:300px;
        }
        .product-card .wish-btn {
          opacity: 0;
          transform: translateX(-50%) translateY(12px);
          transition: opacity 300ms ease, transform 300ms ease;
        }
        .product-card:hover .wish-btn {
          opacity: 1;
          transform: translateX(-50%) translateY(0);
        }
        .product-card:hover .card-img { transform: scale(1.1); }
        .product-card:hover .card-overlay { background-color: rgba(12,15,15,0.08); }

        /* Checkbox Filters */
        .em-checkbox-item { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; cursor: pointer; user-select: none; }
        .em-checkbox { width: 18px; height: 18px; border: 1px solid #acadad; border-radius: 2px; display: flex; align-items: center; justify-content: center; transition: all 0.2s; background: #fff; flex-shrink: 0; }
        .em-checkbox.active { background: #fff; border-color: #ef4444; }
        .em-checkbox-inner { width: 10px; height: 10px; background: #ef4444; border-radius: 1px; }
        .em-label-text { font-size: 0.875rem; color: #5a5c5c; }
        .em-label-text.active { color: #0c0f0f; font-weight: 700; }
        .em-count { color: #acadad; font-size: 0.75rem; margin-left: 4px; }
        .em-more-link { color: #ff3f6c; font-size: 0.875rem; font-weight: 700; cursor: pointer; margin-top: 8px; display: block; border: none; background: none; padding: 0; }

        /* Filter Modal */
        .em-modal-overlay { position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.6); z-index: 2000; display: flex; align-items: center; justify-content: center; backdrop-filter: blur(4px); }
        .em-modal-card { background: #fff; width: 90%; max-width: 1000px; height: 85vh; border-radius: 4px; display: flex; flex-direction: column; box-shadow: 0 10px 40px rgba(0,0,0,0.2); }
        .em-modal-header { padding: 20px 30px; border-bottom: 1px solid #f0f0f0; display: flex; align-items: center; justify-content: space-between; }
        .em-modal-search-wrap { display: flex; align-items: center; gap: 15px; flex: 1; }
        .em-modal-search { border: 1px solid #acadad; border-radius: 2px; padding: 8px 12px; width: 250px; font-size: 0.875rem; outline: none; }
        .em-modal-search:focus { border-color: #ef4444; }
        .em-alpha-index { display: flex; gap: 10px; flex-wrap: wrap; margin-left: 20px; }
        .em-alpha-btn { background: none; border: none; color: #acadad; font-size: 0.8rem; font-weight: 700; cursor: pointer; padding: 4px 6px; transition: color 0.2s; }
        .em-alpha-btn.active { color: #ef4444; }
        .em-modal-body::-webkit-scrollbar { width: 6px; }
        .em-modal-body::-webkit-scrollbar-track { background: #f9f9f9; }
        .em-modal-body::-webkit-scrollbar-thumb { background: #ef4444; border-radius: 9999px; }
        .em-modal-body {
          flex: 1; overflow-y: auto; padding: 30px; display: grid;
          grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
          gap: 15px; align-content: start;
          scrollbar-width: thin; scrollbar-color: #ef4444 #f9f9f9;
        }
        .em-modal-close { background: none; border: none; cursor: pointer; color: #5a5c5c; font-size: 24px; }
        .em-group-title { grid-column: 1 / -1; font-size: 0.875rem; font-weight: 800; color: #0c0f0f; border-bottom: 1px solid #f0f0f0; padding-bottom: 8px; margin-top: 15px; }

        /* Filter section title */
        .em-filter-title {
          font-size: 0.75rem; font-weight: 800;
          text-transform: uppercase; letter-spacing: 0.1em;
          color: #0c0f0f; margin-bottom: 1rem;
          font-family: 'Manrope', sans-serif;
        }

        /* Checkbox */
        input[type="checkbox"].em-chk {
          width: 20px; height: 20px;
          accent-color: #FFC107; border-radius: 4px;
          cursor: pointer; flex-shrink: 0;
        }

        /* Select / dropdown */
        .em-select {
          width: 100%; background: #fff;
          border: 1px solid #acadad; border-radius: 12px;
          padding: 9px 12px; font-size: 0.875rem;
          font-family: 'Inter', sans-serif; outline: none; cursor: pointer;
          color: #2d2f2f;
        }
        .em-select:focus { border-color: #ef4444; box-shadow: 0 0 0 2px rgba(176,37,0,0.15); }

        /* Range input */
        input[type="range"].em-range {
          -webkit-appearance: none; appearance: none;
          width: 100%; height: 4px; border-radius: 9999px;
          background: #f0f0f0; outline: none; cursor: pointer;
          margin-bottom: 16px;
        }
        input[type="range"].em-range::-webkit-slider-thumb {
          -webkit-appearance: none; appearance: none;
          width: 18px; height: 18px; border-radius: 50%;
          background: #ef4444; cursor: pointer;
          box-shadow: 0 1px 4px rgba(239,68,68,0.35);
          border: 2px solid #fff;
        }

        input[type="range"].em-range::-moz-range-thumb {
          width: 18px; height: 18px; border-radius: 50%; border: 2px solid #fff;
          background: #ef4444; cursor: pointer;
          transition: background 0.2s ease;
          box-shadow: 0 1px 4px rgba(239,68,68,0.35);
        }

        /* Dual-thumb range slider */
        .dual-range-thumb {
          position: absolute; width: 100%; height: 4px;
          top: 50%; transform: translateY(-50%);
          pointer-events: none; background: transparent; outline: none;
          -webkit-appearance: none; appearance: none;
        }
        .dual-range-thumb::-webkit-slider-runnable-track {
          background: transparent; height: 4px;
        }
        .dual-range-thumb::-webkit-slider-thumb {
          pointer-events: all; width: 18px; height: 18px;
          border-radius: 50%; background: #ef4444; border: 2px solid #fff;
          cursor: grab; -webkit-appearance: none;
          box-shadow: 0 1px 4px rgba(239,68,68,0.35);
          margin-top: -7px;
        }
        .dual-range-thumb::-moz-range-track {
          background: transparent; height: 4px;
        }
        .dual-range-thumb::-moz-range-thumb {
          pointer-events: all; width: 18px; height: 18px;
          border-radius: 50%; background: #ef4444; border: 2px solid #fff;
          cursor: grab; box-shadow: 0 1px 4px rgba(239,68,68,0.35);
        }

        /* Price inputs */
        .em-price-inp {
          background: #fff; border: none; border-radius: 10px;
          padding: 8px 8px 8px 22px; font-size: 0.75rem; font-weight: 700;
          width: 100%; outline: none; box-shadow: inset 0 0 0 1px transparent;
          font-family: 'Inter', sans-serif;
        }
        .em-price-inp:focus { box-shadow: inset 0 0 0 1px #FFC107; }

        /* Pill buttons (for filter) */
        .em-filter-pill {
          background: #f8f9fa; border: 1px solid #eee;
          border-radius: 9999px; padding: 5px 14px;
          font-size: 0.82rem; font-weight: 700; cursor: pointer;
          transition: background 0.2s, border-color 0.2s; white-space: nowrap;
          font-family: 'Inter', sans-serif;
        }
        .em-filter-pill:hover, .em-filter-pill.active {
          background: #fff; border-color: #ef4444; color: #ef4444;
        }

        /* Type pills in product area */
        .em-type-pill {
          background: #e7e8e8; color: #2d2f2f;
          padding: 12px 24px; border-radius: 9999px; border: none;
          font-weight: 500; font-size: 0.875rem; cursor: pointer;
          transition: background 0.2s; font-family: 'Inter', sans-serif;
          white-space: nowrap;
        }
        .em-type-pill:hover { background: #d2d5d5; }
        .em-type-pill.active {
          background: #ffc63a; color: #fff; font-weight: 700;
        }

        /* Sort select */
        .em-sort-sel {
          appearance: none; background: #fff; border: none;
          border-radius: 9999px; padding: 12px 48px 12px 24px;
          font-size: 0.875rem; font-weight: 700;
          box-shadow: 0 4px 6px rgba(0,0,0,0.04);
          cursor: pointer; outline: none;
          font-family: 'Inter', sans-serif; color: #2d2f2f;
        }
        .em-sort-sel:focus { box-shadow: 0 0 0 2px rgba(255,193,7,0.35); }

        /* Pagination */
        .em-pg-num {
          width: 40px; height: 40px; border-radius: 9999px; border: none;
          display: flex; align-items: center; justify-content: center;
          cursor: pointer; font-weight: 700; font-size: 0.875rem;
          background: transparent; color: #2d2f2f; transition: background 0.2s;
          font-family: 'Inter', sans-serif;
        }
        .em-pg-num:hover { background: #e7e8e8; }
        .em-pg-num.active { background: #0c0f0f; color: #fff; }
        .em-pg-arrow {
          width: 48px; height: 48px; border-radius: 9999px;
          border: 1px solid #acadad; background: transparent;
          display: flex; align-items: center; justify-content: center;
          cursor: pointer; transition: background 0.2s;
        }
        .em-pg-arrow:hover { background: #e7e8e8; }
        .em-pg-arrow:disabled { opacity: 0.4; cursor: not-allowed; }

        /* Active filter chips */
        .em-chip {
          display: inline-flex; align-items: center; gap: 6px;
          background: #0c0f0f; color: #fff;
          border-radius: 9999px; padding: 4px 12px;
          font-size: 0.78rem; font-weight: 700;
        }
        .em-chip button {
          background: none; border: none; color: rgba(255,255,255,0.7);
          cursor: pointer; font-size: 1rem; line-height: 1; padding: 0;
        }
        .em-chip button:hover { color: #fff; }

        /* Sidebar section */
        .em-sidebar-section { border-bottom: 1px solid #e7e8e8; padding: 20px 0; }
        .em-sidebar-section:last-child { border-bottom: none; }

        /* Sidebar scrollbar */
        .em-sidebar-scroll::-webkit-scrollbar { width: 3px; }
        .em-sidebar-scroll::-webkit-scrollbar-track { background: transparent; }
        .em-sidebar-scroll::-webkit-scrollbar-thumb { background: #ef4444; border-radius: 9999px; }
        .em-sidebar-scroll { scrollbar-width: thin; scrollbar-color: #ef4444 transparent; }

        /* Mobile drawer */
        .em-drawer {
          position: fixed; left: 0; top: 0; bottom: 0; width: 320px;
          background: #fff; z-index: 1100;
          box-shadow: 4px 0 30px rgba(0,0,0,0.15);
          padding: 24px; overflow-y: auto;
          transform: translateX(-100%);
          transition: transform 0.35s cubic-bezier(0.4,0,0.2,1);
        }
        .em-drawer.open { transform: translateX(0); }
        .em-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.4); z-index: 1090; display: none; }
        .em-overlay.open { display: block; }


        /* Responsive */
        @media (max-width: 1200px) {
          .em-layout { gap: 40px !important; }
          .em-grid { grid-template-columns: repeat(2,1fr) !important; gap: 50px 30px !important; place-items: center !important; place-self: center !important; }
        }
        @media (max-width: 991px) { .em-sidebar-desk { display: none !important; } }
        
        @media (max-width: 768px) {
          .em-hero-title { font-size: 2.5rem !important; }
          .em-layout { flex-direction: column !important; }
          .em-grid { grid-template-columns: repeat(2,1fr) !important; gap: 16px 16px !important; justify-content: center !important; }
          .em-type-bar { flex-wrap: nowrap; overflow-x: auto; padding-bottom: 8px; }
        }
        @media (max-width: 480px) { .em-grid { grid-template-columns: 1fr !important; justify-content: center !important; } }
      `}</style>

      <link
        href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;600;700;800&display=swap"
        rel="stylesheet"
      />
      <link
        href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200"
        rel="stylesheet"
      />
      <link
        href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.css"
        rel="stylesheet"
      />

      <div className="" >

        <LandingNavbar showAuth />

        {/* ===== MAIN CONTENT ===== */}
        <main className=' py-4 xl:px-28! lg:px-12! sm:px-4 px-2'>



          {/* Two-column layout */}
          <div className="em-layout" style={{ display: 'flex', gap: 100 }}>

            {/* ===== SIDEBAR (desktop) ===== */}
            <aside className="em-sidebar-desk" style={{ width: 256, flexShrink: 0 }}>
              <div style={{ position: 'sticky', top: 132, maxHeight: 'calc(100vh - 150px)', overflowY: 'auto', overflowX: 'hidden', paddingRight: 6 }} className="em-sidebar-scroll">
                {/* Gemini-B2_2026-11-28 START */}
                {/* <EliteSidebar
                  filters={filters}
                  priceInput={priceInput}
                  setPriceInput={setPriceInput}
                  filterOptions={filterOptions}
                  dynamicAttrs={dynamicAttrs}
                  visibleProductTypes={visibleProductTypes}
                  sidebarCategories={sidebarCategories}
                  sidebarSubCategories={sidebarSubCategories}
                  setFilter={setFilter}
                  setSpecFilter={setSpecFilter}
                  // Gemini-B6_2026-12-20 START
                  setSpecRangeFilter={setSpecRangeFilter}
                  setSpecTextFilter={setSpecTextFilter}
                  // Gemini-B6_2026-12-20 END
                  applyPriceFilter={applyPriceFilter}
                  clearAllFilters={clearAllFilters}
                  activeChips={activeChips}
                  onShowMore={(cfg) => setModalConfig(cfg as any)}
                  listingTypes={listingTypes}
                  activeType={activeType}
                  onTypeChange={handleTypeClick}
                /> */}
                <EliteSidebar
                  filters={filters}
                  priceInput={priceInput}
                  setPriceInput={setPriceInput}
                  filterOptions={filterOptions}
                  dynamicAttrs={dynamicAttrs}
                  visibleProductTypes={visibleProductTypes}
                  sidebarCategories={sidebarCategories}
                  sidebarSubCategories={sidebarSubCategories}
                  setFilter={setFilter}
                  onClearLocation={(k) => removeFilter(k)}
                  setSpecFilter={setSpecFilter}
                  // Gemini-B6_2026-12-20 START
                  setSpecRangeFilter={setSpecRangeFilter}
                  setSpecTextFilter={setSpecTextFilter}
                  // Gemini-B6_2026-12-20 END
                  applyPriceFilter={applyPriceFilter}
                  clearAllFilters={clearAllFilters}
                  activeChips={activeChips}
                  onShowMore={(cfg) => setModalConfig(cfg as any)}
                  listingTypes={listingTypes}
                  activeType={activeType}
                  onTypeChange={handleTypeClick}
                />
                {/* Gemini-B2_2026-11-28 END */}


              </div>
            </aside>

            {/* ===== PRODUCT AREA ===== */}
            <div style={{ flex: 1, minWidth: 0 }}>

              {/* Breadcrumb + sort row */}
              <section style={{ marginBottom: 48 }}>
                {/*Namrata 20th Sep-BugUI.12 Start*/}
                {/* Row 1: mobile filter + breadcrumbs + sort */}
				{/*
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div className="d-flex flex-wrap justify-content-between align-items-start align-items-md-center" style={{ gap: 12, marginBottom: 16 }}>  
                   Left: mobile filter btn + breadcrumbs — all on one line 
                    <div className="d-flex flex-column flex-md-row align-items-start align-items-md-center gap-2 gap-md-3"> 
                  
                     Mobile filter toggle 
                    <button className="d-lg-none em-type-pill"
                      onClick={() => setShowFilters(true)}
                      style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}
                    >

                      <i className="bi bi-sliders"></i> Filters
                      {activeChips.length > 0 && (
                        <span style={{ background: '#0c0f0f', color: '#FFC107', borderRadius: 9999, padding: '1px 8px', fontSize: '0.72rem', fontWeight: 800 }}>
                          {activeChips.length}
                        </span>
                      )}
                    </button>

                     Breadcrumbs
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', fontWeight: 600, color: '#0c0f0f', textTransform: 'uppercase', letterSpacing: '0.05em', whiteSpace: 'nowrap', flexWrap: 'nowrap' }}>
                      <Link href="/buyer/browse" style={{ color: '#5a5c5c', textDecoration: 'none', textTransform: 'capitalize' }}>Home</Link>

                      {activeType && (
                        <>
                          <span style={{ color: '#acadad' }}>/</span>
                          <span style={{ color: filters.productTypeIds.length === 0 && filters.categoryIds.length === 0 ? '#0c0f0f' : '#5a5c5c', cursor: 'pointer', textTransform: 'capitalize' }}
                            onClick={() => { const nf = { ...filters, productTypeIds: [], categoryIds: [], subCategoryIds: [], specs: {} }; setFilters(nf); navigate(activeType, search, nf); }}>
                            {activeType}
                          </span>
                        </>
                      )}

                      {filters.productTypeIds.length > 0 && (() => {
                        const pt = taxonomy?.product_types.find(p => String(p.id) === filters.productTypeIds[0]);
                        return pt ? (
                          <>
                            <span style={{ color: '#acadad' }}>/</span>
                            <span style={{ color: filters.categoryIds.length === 0 ? '#0c0f0f' : '#5a5c5c', cursor: 'pointer', textTransform: 'capitalize' }}
                              onClick={() => { const nf = { ...filters, categoryIds: [], subCategoryIds: [], specs: {} }; setFilters(nf); navigate(activeType, search, nf); }}>
                              {pt.name}
                            </span>
                          </>
                        ) : null;
                      })()}

                      {filters.categoryIds.length > 0 && (() => {
                        const cat = taxonomy?.categories.find(c => String(c.id) === filters.categoryIds[0]);
                        return cat ? (
                          <>
                            <span style={{ color: '#acadad' }}>/</span>
                            <span style={{ color: filters.subCategoryIds.length === 0 ? '#0c0f0f' : '#5a5c5c', cursor: 'pointer', textTransform: 'capitalize' }}
                              onClick={() => { const nf = { ...filters, subCategoryIds: [], specs: {} }; setFilters(nf); navigate(activeType, search, nf); }}>
                              {cat.name || cat.category_name}
                            </span>
                          </>
                        ) : null;
                      })()}

                      {filters.subCategoryIds.length > 0 && (() => {
                        const sub = taxonomy?.sub_categories.find(s => String(s.id) === filters.subCategoryIds[0]);
                        return sub ? (
                          <>
                            <span style={{ color: '#acadad' }}>/</span>
                            <span style={{ color: '#0c0f0f', textTransform: 'capitalize' }} >{sub.name}</span>
                          </>
                        ) : null;
                      })()}
                    </div>
                  </div>

                  Right: Sort only 
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <select
                      className="em-sort-sel"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value)}
                      style={{ padding: '8px 36px 8px 16px', border: '1px solid #e7e8e8', borderRadius: 8, fontSize: '0.85rem', fontWeight: 600, background: '#fff', color: '#0c0f0f', boxShadow: 'none' }}
                    >
                      <option value="featured">Sort by: Recommended</option>
                      <option value="newest">Sort by: Newest</option>
                      <option value="price_asc">Sort by: Price (Low to High)</option>
                      <option value="price_desc">Sort by: Price (High to Low)</option>
                    </select>
                    <span
                      className="material-symbols-outlined"
                      style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: '#0c0f0f', fontSize: 20 }}
                    >
                      expand_more
                    </span>
                  </div>
                </div>
				*/}
                {/* Row 2: result count */}
                {/* Row 1: mobile/tablet filter + breadcrumbs + sort */}
                <div style={{ marginBottom: 16 }}>
                  
                  {/* --- DESKTOP/LAPTOP VIEW (Original exact structure, hidden on mobile & tablets) --- */}
                  <div className="d-none d-lg-flex flex-wrap justify-content-between align-items-center w-100" style={{ gap: 12 }}>
                    
                    {/* Left: filter btn + breadcrumbs */}
                    <div className="em-type-bar" style={{ display: 'flex', flexWrap: 'nowrap', gap: 12, alignItems: 'center', overflow: 'hidden' }}>
                      <button
                        className="d-lg-none em-type-pill"
                        onClick={() => setShowFilters(true)}
                        style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}
                      >
                        <i className="bi bi-sliders"></i> Filters
                        {activeChips.length > 0 && (
                          <span style={{ background: '#0c0f0f', color: '#FFC107', borderRadius: 9999, padding: '1px 8px', fontSize: '0.72rem', fontWeight: 800 }}>
                            {activeChips.length}
                          </span>
                        )}
                      </button>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', fontWeight: 600, color: '#0c0f0f', textTransform: 'uppercase', letterSpacing: '0.05em', whiteSpace: 'nowrap' }}>
                        <Link href="/buyer/browse" style={{ color: '#5a5c5c', textDecoration: 'none', textTransform: 'capitalize' }}>Home</Link>

                        {activeType && (
                          <>
                            <span style={{ color: '#acadad' }}>/</span>
                            <span style={{ color: filters.productTypeIds.length === 0 && filters.categoryIds.length === 0 ? '#0c0f0f' : '#5a5c5c', cursor: 'pointer', textTransform: 'capitalize' }}
                              onClick={() => { const nf = { ...filters, productTypeIds: [], categoryIds: [], subCategoryIds: [], specs: {} }; setFilters(nf); navigate(activeType, search, nf); }}>
                              {activeType}
                            </span>
                          </>
                        )}

                        {filters.productTypeIds.length > 0 && (() => {
                          const pt = taxonomy?.product_types.find(p => String(p.id) === filters.productTypeIds[0]);
                          return pt ? (
                            <>
                              <span style={{ color: '#acadad' }}>/</span>
                              <span style={{ color: filters.categoryIds.length === 0 ? '#0c0f0f' : '#5a5c5c', cursor: 'pointer', textTransform: 'capitalize' }}
                                onClick={() => { const nf = { ...filters, categoryIds: [], subCategoryIds: [], specs: {} }; setFilters(nf); navigate(activeType, search, nf); }}>
                                {pt.name}
                              </span>
                            </>
                          ) : null;
                        })()}

                        {filters.categoryIds.length > 0 && (() => {
                          const cat = taxonomy?.categories.find(c => String(c.id) === filters.categoryIds[0]);
                          return cat ? (
                            <>
                              <span style={{ color: '#acadad' }}>/</span>
                              <span style={{ color: filters.subCategoryIds.length === 0 ? '#0c0f0f' : '#5a5c5c', cursor: 'pointer', textTransform: 'capitalize' }}
                                onClick={() => { const nf = { ...filters, subCategoryIds: [], specs: {} }; setFilters(nf); navigate(activeType, search, nf); }}>
                                {cat.name || cat.category_name}
                              </span>
                            </>
                          ) : null;
                        })()}

                        {filters.subCategoryIds.length > 0 && (() => {
                          const sub = taxonomy?.sub_categories.find(s => String(s.id) === filters.subCategoryIds[0]);
                          return sub ? (
                            <>
                              <span style={{ color: '#acadad' }}>/</span>
                              <span style={{ color: '#0c0f0f', textTransform: 'capitalize' }} >{sub.name}</span>
                            </>
                          ) : null;
                        })()}
                      </div>
                    </div>

                    {/* Right: Sort only */}
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <select
                        className="em-sort-sel"
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value)}
                        style={{ padding: '8px 36px 8px 16px', border: '1px solid #e7e8e8', borderRadius: 8, fontSize: '0.85rem', fontWeight: 600, background: '#fff', color: '#0c0f0f', boxShadow: 'none' }}
                      >
                        <option value="featured">Sort by: Recommended</option>
                        <option value="newest">Sort by: Newest</option>
                        <option value="price_asc">Sort by: Price (Low to High)</option>
                        <option value="price_desc">Sort by: Price (High to Low)</option>
                      </select>
                      <span className="material-symbols-outlined" style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: '#0c0f0f', fontSize: 20 }}>
                        expand_more
                      </span>
                    </div>
                  </div>

                  {/* --- MOBILE & TABLET VIEW (Stacked, hidden on desktop) --- */}
                  <div className="d-flex d-lg-none flex-column w-100">
                    
                    {/* Top Row: Filters & Sort Level with each other */}
                    <div className="d-flex justify-content-between align-items-center w-100 mb-3">
                      <button
                        className="em-type-pill"
                        onClick={() => setShowFilters(true)}
                        style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0, padding: '8px 16px' }}
                      >
                        <i className="bi bi-sliders"></i> Filters
                        {activeChips.length > 0 && (
                          <span style={{ background: '#0c0f0f', color: '#FFC107', borderRadius: 9999, padding: '1px 8px', fontSize: '0.72rem', fontWeight: 800 }}>
                            {activeChips.length}
                          </span>
                        )}
                      </button>

                      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                        <select
                          className="em-sort-sel"
                          value={sortBy}
                          onChange={(e) => setSortBy(e.target.value)}
                          style={{ padding: '8px 36px 8px 16px', border: '1px solid #e7e8e8', borderRadius: 8, fontSize: '0.85rem', fontWeight: 600, background: '#fff', color: '#0c0f0f', boxShadow: 'none' }}
                        >
                          <option value="featured">Sort by: Recommended</option>
                          <option value="newest">Sort by: Newest</option>
                          <option value="price_asc">Sort by: Price (Low to High)</option>
                          <option value="price_desc">Sort by: Price (High to Low)</option>
                        </select>
                        <span className="material-symbols-outlined" style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: '#0c0f0f', fontSize: 20 }}>
                          expand_more
                        </span>
                      </div>
                    </div>

                    {/* Bottom Row: Perfectly Centered Breadcrumbs */}
                    <div className="em-type-bar d-flex justify-content-center w-100" style={{ overflowX: 'auto', paddingBottom: 4 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', fontWeight: 600, color: '#0c0f0f', textTransform: 'uppercase', letterSpacing: '0.05em', whiteSpace: 'nowrap' }}>
                        <Link href="/buyer/browse" style={{ color: '#5a5c5c', textDecoration: 'none', textTransform: 'capitalize' }}>Home</Link>

                        {activeType && (
                          <>
                            <span style={{ color: '#acadad' }}>/</span>
                            <span style={{ color: filters.productTypeIds.length === 0 && filters.categoryIds.length === 0 ? '#0c0f0f' : '#5a5c5c', cursor: 'pointer', textTransform: 'capitalize' }}
                              onClick={() => { const nf = { ...filters, productTypeIds: [], categoryIds: [], subCategoryIds: [], specs: {} }; setFilters(nf); navigate(activeType, search, nf); }}>
                              {activeType}
                            </span>
                          </>
                        )}

                        {filters.productTypeIds.length > 0 && (() => {
                          const pt = taxonomy?.product_types.find(p => String(p.id) === filters.productTypeIds[0]);
                          return pt ? (
                            <>
                              <span style={{ color: '#acadad' }}>/</span>
                              <span style={{ color: filters.categoryIds.length === 0 ? '#0c0f0f' : '#5a5c5c', cursor: 'pointer', textTransform: 'capitalize' }}
                                onClick={() => { const nf = { ...filters, categoryIds: [], subCategoryIds: [], specs: {} }; setFilters(nf); navigate(activeType, search, nf); }}>
                                {pt.name}
                              </span>
                            </>
                          ) : null;
                        })()}

                        {filters.categoryIds.length > 0 && (() => {
                          const cat = taxonomy?.categories.find(c => String(c.id) === filters.categoryIds[0]);
                          return cat ? (
                            <>
                              <span style={{ color: '#acadad' }}>/</span>
                              <span style={{ color: filters.subCategoryIds.length === 0 ? '#0c0f0f' : '#5a5c5c', cursor: 'pointer', textTransform: 'capitalize' }}
                                onClick={() => { const nf = { ...filters, subCategoryIds: [], specs: {} }; setFilters(nf); navigate(activeType, search, nf); }}>
                                {cat.name || cat.category_name}
                              </span>
                            </>
                          ) : null;
                        })()}

                        {filters.subCategoryIds.length > 0 && (() => {
                          const sub = taxonomy?.sub_categories.find(s => String(s.id) === filters.subCategoryIds[0]);
                          return sub ? (
                            <>
                              <span style={{ color: '#acadad' }}>/</span>
                              <span style={{ color: '#0c0f0f', textTransform: 'capitalize' }} >{sub.name}</span>
                            </>
                          ) : null;
                        })()}
                      </div>
                    </div>
                  </div>

                </div>
                {/* Row 2: result count */}
                 {/*Namrata 20th Sep-BugUI.12 End*/}
                {!loading && data && (
                  <p style={{ textAlign: 'center', fontSize: '0.85rem', color: '#5a5c5c', margin: 0, fontWeight: 500 }}>
                    {data.pagination.total > 0
                      ? <>Showing <strong>{(page - 1) * 12 + 1}–{Math.min(page * 12, data.pagination.total)}</strong> of <strong>{data.pagination.total}</strong> results</>
                      : <>Showing <strong>0</strong> results</>}
                  </p>
                )}

              </section>

              {/* Active filter chips */}
              {activeChips.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 24 }}>
                  {activeChips.map(chip => (
                    <span key={chip.key + (chip.val || '')} className="em-chip">
                      {chip.label}
                      <button onClick={() => {
                        if (chip.key === 'price') {
                          const newF = { ...filters, minPrice: '', maxPrice: '' };
                          setPriceInput({ min: '', max: '' });
                          setFilters(newF); setPage(1); navigate(activeType, search, newF);
                        } else removeFilter(chip.key, chip.val);
                      }}>×</button>
                    </span>
                  ))}

                  <button
                    onClick={clearAllFilters}
                    style={{ background: 'none', border: 'none', color: '#5a5c5c', fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}
                  >
                    Clear all
                  </button>

                </div>
              )}

              {/* Top Banner Ad */}
              <div className="mb-4">
                <AdBanner position="top_banner" page="browse" />
              </div>

              {/* Product Grid */}
              <section
                className="em-grid"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: '0px 45px',
                  position: 'relative',
                  padding:" 20px ",
                  justifyContent:"center",
                  alignItems:"center",
                  minHeight: 200,
                  opacity: loading ? 0.5 : 1,
                  transition: 'opacity 0.3s ease',
                  pointerEvents: loading ? 'none' : 'auto',
                }}
              >
                {loading && (
                  <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', zIndex: 10 }}>
                    <div className="spinner-grow text-warning" role="status" style={{ width: '2.5rem', height: '2.5rem' }}>
                      <span className="visually-hidden">Loading…</span>
                    </div>
                  </div>
                )}

                {sortedProducts.length > 0 ? sortedProducts.map((p, index) => {
                  const adInsertIndex = sortedProducts.length >= 6 ? 5 : sortedProducts.length - 1;
                  const isAdPosition = infeedAd && index === adInsertIndex;
                  const baseUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1\/?$/, '') || (typeof window !== 'undefined' ? window.location.origin : '');
                  const adMediaUrl = infeedAd ? (infeedAd.media_path.startsWith('http') ? infeedAd.media_path : `${baseUrl}/uploads/advertisements/${infeedAd.media_path.replace(/^\//, '')}`) : '';
                  return (
                    <Fragment key={p.id}>
                      <ProductCard
                        p={p}
                        wishlisted={wishlist.some(id => Number(id) === Number(p.id))}
                        onWishlist={handleWishlist}
                      />
                      {isAdPosition && infeedAd && (
                        <div style={{ gridColumn: '1 / -1', width: '100%', margin: '16px 0', borderRadius: 12, overflow: 'hidden' }}>
                          {infeedAd.target_url ? (
                            <a
                              href={infeedAd.target_url}
                              target={infeedAd.target_url.startsWith('http') ? '_blank' : '_self'}
                              rel={infeedAd.target_url.startsWith('http') ? 'noopener noreferrer' : undefined}
                              style={{ display: 'block', textDecoration: 'none', cursor: 'pointer' }}
                            >
                              {infeedAd.ad_type === 'video' ? (
                                <VideoAdPlayer
                                  src={adMediaUrl}
                                  style={{ width: '100%', maxHeight: 300, display: 'block', borderRadius: 12 }}
                                />
                              ) : (
                                <img
                                  src={adMediaUrl}
                                  alt={infeedAd.title}
                                  style={{ width: '100%', maxHeight: 300, display: 'block', borderRadius: 12 }}
                                />
                              )}
                            </a>
                          ) : (
                            <>
                              {infeedAd.ad_type === 'video' ? (
                                <VideoAdPlayer
                                  src={adMediaUrl}
                                  style={{ width: '100%', maxHeight: 400, objectFit: 'cover', display: 'block', borderRadius: 12 }}
                                />
                              ) : (
                                <img
                                  src={adMediaUrl}
                                  alt={infeedAd.title}
                                  style={{ width: '100%', maxHeight: 400, objectFit: 'cover', display: 'block', borderRadius: 12 }}
                                />
                              )}
                            </>
                          )}
                          {infeedAd.short_description && (
                            <div
                              className="ad-caption"
                              style={{ textAlign: 'center', margin: '6px 0 0', fontSize: '0.8rem', color: '#888' }}
                              dangerouslySetInnerHTML={{ __html: infeedAd.short_description }}
                            />
                          )}
                        </div>
                      )}
                    </Fragment>
                  );
                }) : !loading ? (
                  <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '80px 0' }}>
                    <span className="material-symbols-outlined" style={{ fontSize: 64, color: '#acadad', display: 'block', marginBottom: 16 }}>search</span>
                    <h3 className="em-heading" style={{ fontWeight: 700, color: '#0c0f0f', marginBottom: 8 }}>No results found</h3>
                    <p style={{ color: '#5a5c5c' }}>Try adjusting your search or filters.</p>
                    {activeChips.length > 0 && (
                      <button
                        onClick={clearAllFilters}
                        style={{ background: '#0c0f0f', color: '#fff', border: 'none', borderRadius: 12, padding: '10px 24px', fontWeight: 700, cursor: 'pointer', marginTop: 12 }}
                      >
                        Clear Filters
                      </button>
                    )}
                  </div>
                ) : null}
              </section>


              {/* Pagination */}
              {data && data.pagination && data.pagination.total_pages > 1 && (
                <div style={{ marginTop: 64, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 16 }}>
                  <button
                    className="em-pg-arrow"
                    disabled={page === 1}
                    onClick={() => setPage(page - 1)}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: 20 }}>chevron_left</span>
                  </button>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {Array.from({ length: data.pagination.total_pages }, (_, i) => (
                      <button
                        key={i}
                        className={`em-pg-num ${page === i + 1 ? 'active' : ''}`}
                        onClick={() => setPage(i + 1)}
                      >
                        {i + 1}
                      </button>
                    ))}
                  </div>
                  <button
                    className="em-pg-arrow"
                    disabled={page === data.pagination.total_pages}
                    onClick={() => setPage(page + 1)}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: 20 }}>chevron_right</span>
                  </button>
                </div>
              )}
              <div className="container mb-5 xl:px-28">
                <AdBanner position="footer" page="browse" />
              </div>
            </div>

          </div>

        </main>


        {/* ===== MOBILE FILTER DRAWER ===== */}
        <div className={`em-overlay ${showFilters ? 'open' : ''}`} onClick={() => setShowFilters(false)} />
        <div className={`em-drawer em-sidebar-scroll ${showFilters ? 'open' : ''}`}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
            <h5 className="em-heading" style={{ fontWeight: 700, margin: 0, fontSize: '1.1rem' }}>
              Filters {activeChips.length > 0 && (
                <span style={{ background: '#0c0f0f', color: '#FFC107', borderRadius: 9999, padding: '1px 8px', fontSize: '0.72rem', fontWeight: 800, marginLeft: 6 }}>
                  {activeChips.length}
                </span>
              )}
            </h5>
            <button style={{ background: 'none', border: 'none', fontSize: '1.4rem', cursor: 'pointer', color: '#0c0f0f' }} onClick={() => setShowFilters(false)}>×</button>
          </div>
          {/* Gemini-B2_2026-11-28 START */}
          {/* <EliteSidebar
            filters={filters}
            priceInput={priceInput}
            setPriceInput={setPriceInput}
            filterOptions={filterOptions}
            dynamicAttrs={dynamicAttrs}
            visibleProductTypes={visibleProductTypes}
            sidebarCategories={sidebarCategories}
            sidebarSubCategories={sidebarSubCategories}
            setFilter={setFilter}
            setSpecFilter={setSpecFilter}
            // Gemini-B6_2026-12-20 START
            setSpecRangeFilter={setSpecRangeFilter}
            setSpecTextFilter={setSpecTextFilter}
            // Gemini-B6_2026-12-20 END
            applyPriceFilter={applyPriceFilter}
            clearAllFilters={clearAllFilters}
            activeChips={activeChips}
            onShowMore={(cfg) => setModalConfig(cfg as any)}
            listingTypes={listingTypes}
            activeType={activeType}
            onTypeChange={handleTypeClick}
          /> */}
          <EliteSidebar
            filters={filters}
            priceInput={priceInput}
            setPriceInput={setPriceInput}
            filterOptions={filterOptions}
            dynamicAttrs={dynamicAttrs}
            visibleProductTypes={visibleProductTypes}
            sidebarCategories={sidebarCategories}
            sidebarSubCategories={sidebarSubCategories}
            setFilter={setFilter}
            onClearLocation={(k) => removeFilter(k)}
            setSpecFilter={setSpecFilter}
            // Gemini-B6_2026-12-20 START
            setSpecRangeFilter={setSpecRangeFilter}
            setSpecTextFilter={setSpecTextFilter}
            // Gemini-B6_2026-12-20 END
            applyPriceFilter={applyPriceFilter}
            clearAllFilters={clearAllFilters}
            activeChips={activeChips}
            onShowMore={(cfg) => setModalConfig(cfg as any)}
            listingTypes={listingTypes}
            activeType={activeType}
            onTypeChange={handleTypeClick}
          />
          {/* Gemini-B2_2026-11-28 END */}
        </div>

        {/* Footer Ad Banner */}


        <Footer />
      </div>
      {modalConfig && (
        <FilterModal
          title={modalConfig.title}
          items={modalConfig.items.map(it => ({ id: Number(it.id) || String(it.id), name: it.name }))}
          selectedIds={modalConfig.selectedIds}
          onSelect={(id) => {
            if (modalConfig.type === 'brand') setFilter('brandIds', id);
            else if (modalConfig.type === 'color') setFilter('colors', id);
            else if (modalConfig.type === 'spec' && modalConfig.specKey) setSpecFilter(modalConfig.specKey, id);
            else if (modalConfig.type === 'productType') setFilter('productTypeIds', id);
            else if (modalConfig.type === 'category') setFilter('categoryIds', id);
            else if (modalConfig.type === 'subCategory') setFilter('subCategoryIds', id);
            else if (modalConfig.type === 'size') setFilter('sizes', id);
            else if (modalConfig.type === 'gender') setFilter('genders', id);
            // Gemini-F1_2026-11-28 START
            else if (modalConfig.type === 'state') setFilter('states', id);
            else if (modalConfig.type === 'city') setFilter('cities', id);
            // Gemini-F1_2026-11-28 END
            setModalConfig(prev => {
              if (!prev) return null;
              const isSelected = prev.selectedIds.includes(id);
              return {
                ...prev,
                selectedIds: isSelected
                  ? prev.selectedIds.filter(s => s !== id)
                  : [...prev.selectedIds, id],
              };
            });
          }}
          onClose={() => setModalConfig(null)}
        />
      )}
    </>
  );
}

function FilterModal({
  title, items, selectedIds, onSelect, onClose
}: {
  title: string;
  items: Array<{ id: number | string; name: string }>;
  selectedIds: string[];
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState('');
  const [activeLetter, setActiveLetter] = useState('');

  // Gemini-F1_2026-11-28 START
  // const filtered = items.filter(item =>
  //   item.name.toLowerCase().includes(search.toLowerCase()) &&
  //   (activeLetter ? item.name.toUpperCase().startsWith(activeLetter) : true)
  // );
  const qLower = search.trim().toLowerCase();
  const filtered = items.filter(item =>
    item.name.toLowerCase().includes(qLower) &&
    (activeLetter ? item.name.toUpperCase().startsWith(activeLetter) : true)
  );
  const displayFiltered = filtered.slice(0, 250);
  // Gemini-F1_2026-11-28 END

  const alphabet = ['All', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];

  // Gemini-F1_2026-11-28 START
  // const grouped = filtered.reduce((acc, item) => {
  const grouped = displayFiltered.reduce((acc, item) => {
  // Gemini-F1_2026-11-28 END
    const first = item.name.charAt(0).toUpperCase();
    const group = /[A-Z]/.test(first) ? first : '#';
    if (!acc[group]) acc[group] = [];
    acc[group].push(item);
    return acc;
  }, {} as Record<string, typeof items>);

  const sortedGroups = Object.keys(grouped).sort((a, b) => {
    if (a === '#') return -1;
    if (b === '#') return 1;
    return a.localeCompare(b);
  });

  return (
    <div className="em-modal-overlay" onClick={onClose}>
      <div className="em-modal-card" onClick={e => e.stopPropagation()}>
        <div className="em-modal-header">
          <div className="em-modal-search-wrap">
            <input
              className="em-modal-search"
              placeholder={`Search ${title}`}
              value={search}
              onChange={e => setSearch(e.target.value)}
              autoFocus
            />
            <div className="em-alpha-index">
              {alphabet.map(l => (
                <button
                  key={l}
                  className={`em-alpha-btn ${activeLetter === (l === 'All' ? '' : l) ? 'active' : ''}`}
                  onClick={() => setActiveLetter(prev => prev === (l === 'All' ? '' : l) ? '' : (l === 'All' ? '' : l))}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
          <button className="em-modal-close" onClick={onClose}>&times;</button>
        </div>
        <div className="em-modal-body">
          {sortedGroups.map(group => (
            <div key={group} style={{ display: 'contents' }}>
              <div className="em-group-title">{group}</div>
              {grouped[group].map(item => (
                <div
                  key={item.id}
                  className="em-checkbox-item"
                  onClick={() => onSelect(String(item.id))}
                  style={{ margin: 0 }}
                >
                  <div className={`em-checkbox ${selectedIds.includes(String(item.id)) ? 'active' : ''}`}>
                    {selectedIds.includes(String(item.id)) && <div className="em-checkbox-inner" />}
                  </div>
                  <span className={`em-label-text ${selectedIds.includes(String(item.id)) ? 'active' : ''}`}>
                    {item.name}
                  </span>
                </div>
              ))}
            </div>
          ))}
          {filtered.length === 0 && (
            <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: 40, color: '#acadad' }}>
              No results found
            </div>
          )}
          {/* Gemini-F1_2026-11-28 START */}
          {filtered.length > 250 && (
            <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '8px 12px', color: '#5a5c5c', fontSize: '0.78rem' }}>
              Showing first 250 of {filtered.length} — use search or A–Z letters above to narrow results
            </div>
          )}
          {/* Gemini-F1_2026-11-28 END */}
        </div>
      </div>
    </div>
  );
}


// ── ProductCard ────────────────────────────────────────────────────────────────
function resolveImg(img: string): string {
  if (!img) return '';
  if (img.startsWith('http')) return img;
  if (img.startsWith('uploads/')) return `${BACKEND_URL}/${img}`;
  return `${BACKEND_URL}/uploads/products/${img}`;
}

function parseImages(p: Product): string[] {
  const arr: string[] = [];
  if (p.images) {
    if (Array.isArray(p.images)) {
      arr.push(...p.images.filter(Boolean));
    } else {
      try {
        const parsed = JSON.parse(p.images as string);
        if (Array.isArray(parsed)) arr.push(...parsed.filter(Boolean));
        else arr.push(p.images as string);
      } catch {
        arr.push(p.images as string);
      }
    }
  }
  if (arr.length === 0 && p.primary_image) arr.push(p.primary_image);
  if (arr.length === 0 && p.image) arr.push(p.image);
  return arr.filter(Boolean);
}

interface ProductCardProps {
  p: Product;
  wishlisted: boolean;
  onWishlist: (p: Product, e: React.MouseEvent) => void;
}

function ProductCard({ p, wishlisted, onWishlist }: ProductCardProps) {
  const [imgIdx, setImgIdx] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const images = useMemo(() => parseImages(p), [p]);

  const startScroll = () => {
    if (images.length <= 1) return;
    timerRef.current = setInterval(() => setImgIdx(i => (i + 1) % images.length), 1600);
  };
  const stopScroll = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setImgIdx(0);
  };
  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current); }, []);

  const isRent = p.listing_type === 'rent';
  const originalPrice = Number(p.original_price || 0);
  const sellingPrice = Number(p.selling_price || p.price || p.original_price || 0);
  const rentalPrice = Number(p.rental_cost || p.price || 0);
  const hasDiscount = !isRent && sellingPrice < originalPrice && originalPrice > 0;
  const slug = `${p.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}-${p.id}`;
  const tooltipText = isRent ? 'This item is available for Rent' : 'This item is available for Sale';

  return (
    <div className="product-card  rounded-2xl flex flex-col cursor-pointer" onMouseEnter={startScroll} onMouseLeave={stopScroll}>
      <Link href={`/buyer/product/${slug}`} style={{ textDecoration: 'none', color: 'inherit', display: 'flex', flexDirection: 'column' }}>

        {/* ── Image wrapper ── */}
        <div className="relative w-[300px] overflow-hidden rounded-2xl mb-3">
          {images.length > 0 ? images.map((img, i) => (
            <img
              key={i}
              src={resolveImg(img)}
              alt={p.title}
              className="card-img w-full   aspect-[4/5] object-cover rounded-2xl transition-[opacity,transform] duration-700"
              style={{ opacity: i === imgIdx ? 1 : 0, position: i === 0 ? 'relative' : 'absolute', top: 0, left: 0 }}
            />
          )) : (
            <div className="w-full  rounded-2xl  aspect-[4/5] bg-[#f0f1f1] flex items-center justify-center">
              <i className="bi bi-image text-5xl text-[#acadad]"></i>
            </div>
          )}

          {/* Listing type badge */}
          <div
            className="absolute top-3 left-3 z-[4] flex items-center gap-1 px-[10px] py-1 rounded-full bg-white/80 text-[#0c0f0f] backdrop-blur-sm shadow-[0_2px_8px_rgba(0,0,0,0.12)] cursor-help select-none"
            style={{ fontSize: '0.62rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em' }}
            title={tooltipText}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 11, fontVariationSettings: "'FILL' 1, 'wght' 500" }}>
              {isRent ? 'schedule' : 'sell'}
            </span>
            {isRent ? 'Rent' : 'Buy'}
          </div>
          <div
            className="absolute top-3 right-3 z-[4] bg-black  w-8 h-8 pt-1.5 flex items-center justify-center    rounded-full  text-[#0c0f0f]  select-none"

            title={tooltipText}
          >
            <button
              className={``}
              onClick={(e) => onWishlist(p, e)}
            >
              <span
                className="material-symbols-outlined"
                style={{ fontSize: 20, color: '#ef4444', fontVariationSettings: wishlisted ? "'FILL' 1, 'wght' 600" : "'FILL' 0, 'wght' 400" }}
              >
                favorite
              </span>
            </button>

          </div>
          {
            (p.seller_brand || p.brand_name || p.brand) &&
            (
              <div
                className="absolute bottom-0  left-0 z-[4]  bg-black/50  w-full h-8 pt-1 flex items-center justify-center    rounded-b-2xl  text-[#0c0f0f]  select-none"

                title={tooltipText}
              >
                {(
                  <p className=" font-semibold text-white truncate m-0! ">
                    {p.seller_brand || p.brand_name || p.brand}
                  </p>
                )}
              </div>
            )
          }



          {/* Image dots */}
          {images.length > 1 && (
            <div className="absolute bottom-[10px] left-1/2 -translate-x-1/2 z-[4] flex gap-[5px]">
              {images.map((_, i) => (
                <div
                  key={i}
                  className="h-[5px] rounded-full transition-all duration-300"
                  style={{ width: i === imgIdx ? 14 : 5, background: i === imgIdx ? '#FFC107' : 'rgba(255,255,255,0.6)' }}
                />
              ))}
            </div>
          )}

          {/* Wishlist button
          <button
            className={`wish-btn absolute bottom-4 left-1/2 z-[3] flex items-center gap-[7px] px-5 py-[9px] rounded-full! text-[0.82rem] font-bold border-none cursor-pointer whitespace-nowrap backdrop-blur-sm shadow-xl ${wishlisted ? 'bg-[#FFC107] text-[#3d2b00]' : 'bg-[rgba(12,15,15,0.88)] text-white'}`}
            onClick={(e) => onWishlist(p, e)}
          >
            <span
              className="material-symbols-outlined"
              style={{ fontSize: 16, fontVariationSettings: wishlisted ? "'FILL' 1, 'wght' 600" : "'FILL' 0, 'wght' 400" }}
            >
              favorite
            </span>
            {wishlisted ? 'Wishlisted' : 'Wishlist'}
          </button> */}
        </div>

        {/* ── Product info ── */}
        <div className="px-2 pb-3">
          <div className="flex justify-between items-start gap-2">
            <div className="flex-1 min-w-0">
              <h3 className="text-lg font-bold! text-[#0c0f0f] text-[1.125rem]! mb-0.5 truncate" style={{ fontFamily: 'Manrope, sans-serif', letterSpacing: '-0.02em' }}>
                {p.title}
              </h3>
              <div className="flex items-center gap-2">
                <p className="text-sm text-[#5a5c5c] m-0! truncate">
                  {p.category ? p.category.charAt(0).toUpperCase() + p.category.slice(1) : '\u00A0'}
                </p>
                {p.seller_rating_count !== undefined && (
                  <div className="flex items-center gap-1 text-xs" style={{ color: '#FFC107' }}>
                    <i className="bi bi-star-fill"></i>
                    <span className="font-bold">{Number(p.seller_rating_count) > 0 ? p.seller_rating_count : '0'}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex-shrink-0 flex flex-col items-end gap-1">
              {isRent ? (
                <div className="flex flex-col items-end">
                  <span className="font-bold text-[#FFC107] whitespace-nowrap">
                    ₹{rentalPrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}<span className="text-[10px] ml-1 text-[#5a5c5c] font-medium uppercase">/day</span>
                  </span>
                  {/* Empty space to match sale badge height */}
                  {
                    p.orignal_brand && (
                      <div className="px-2 py-0.5 rounded-full bg-[#d6b06b] max-w-[100px]">

                        <p className="text-[10px] font-bold text-white m-0! truncate uppercase">
                          {p.orignal_brand}
                        </p>


                      </div>
                    )
                  }
                </div>
              ) : (
                <div className="flex flex-col items-end">
                  <span className="font-bold text-[#FFC107] whitespace-nowrap">₹{sellingPrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                  {
                    p.orignal_brand && (
                      <div className="px-2 py-0.5 rounded-full bg-[#d6b06b] max-w-[100px]">

                        <p className="text-[10px] font-bold text-white m-0! truncate uppercase">
                          {p.orignal_brand}
                        </p>


                      </div>
                    )
                  }
                </div>
              )}
            </div>
          </div>
        </div>
      </Link>
    </div>
  );
}

const RENDER_STRATEGY: Readonly<Record<string, 'picklist' | 'text' | 'numeric'>> = {
  picklist: 'picklist',
  dropdown: 'picklist',   // common alias for picklist
  select: 'picklist',
  multiselect: 'picklist',
  text: 'text',
  string: 'text',
  textarea: 'text',
  numeric: 'numeric',
  number: 'numeric',
  integer: 'numeric',
  range: 'numeric',
};

// Allowlist: only types in this set are shown in the sidebar.
const SIDEBAR_ATTR_TYPES: ReadonlySet<string> = new Set(
  (process.env.NEXT_PUBLIC_SIDEBAR_ATTR_TYPES || 'picklist')
    .split(',')
    .map(s => s.trim().toLowerCase())
    .filter(Boolean)
);

// Resolve the normalised type for an attribute.
// Falls back to 'picklist' so attributes without a type field always render.
function resolveAttrType(raw: string | undefined): 'picklist' | 'text' | 'numeric' {
  const key = (raw || '').toLowerCase();
  return RENDER_STRATEGY[key] ?? 'picklist';
}

interface EliteSidebarProps {
  filters: ActiveFilters;
  priceInput: { min: string; max: string };
  setPriceInput: (v: { min: string; max: string }) => void;
  filterOptions: FilterOptions | null;
  dynamicAttrs: DynamicAttribute[];
  visibleProductTypes: Array<{ id: number; name: string }>;
  sidebarCategories: Array<{ id: number; name: string; field_config?: string }>;
  sidebarSubCategories: Array<{ id: number; name: string; field_config?: string }>;
  setFilter: (key: keyof Omit<ActiveFilters, 'specs'>, val: string) => void;
  setSpecFilter: (attrName: string, val: string) => void;
  // Gemini-B6_2026-12-20 START
  setSpecRangeFilter: (attrName: string, minVal: string, maxVal: string) => void;
  setSpecTextFilter: (attrName: string, val: string) => void;
  // Gemini-B6_2026-12-20 END
  applyPriceFilter: () => void;
  clearAllFilters: () => void;
  activeChips: { label: string; key: string }[];
  // Gemini-F1_2026-11-28 START
  // onShowMore: (config: { type: 'brand' | 'color' | 'spec' | 'category' | 'productType' | 'subCategory' | 'size' | 'gender'; title: string; items: any[]; selectedIds: string[]; specKey?: string }) => void;
  onShowMore: (config: { type: 'brand' | 'color' | 'spec' | 'category' | 'productType' | 'subCategory' | 'size' | 'gender' | 'state' | 'city'; title: string; items: any[]; selectedIds: string[]; specKey?: string }) => void;
  // Gemini-F1_2026-11-28 END
  // Gemini-B2_2026-11-28
  onClearLocation?: (key: 'states' | 'cities') => void;
  listingTypes: ListingType[];
  activeType: string;
  onTypeChange: (type: string) => void;
}

// Gemini-B1_2026-11-28 START
function SidebarSectionTitle({
  id, label, count, isOpen, onToggle,
}: {
  id: string;
  label: string;
  count?: number;
  isOpen: boolean;
  onToggle: (id: string) => void;
}) {
  return (
    <div
      className="em-filter-title"
      onClick={() => onToggle(id)}
      style={{ cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: isOpen ? 10 : 0 }}
    >
      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        {label}
        {count !== undefined && count > 0 && (
          <span style={{ background: '#FFC107', color: '#3d2b00', borderRadius: 9999, padding: '1px 7px', fontSize: '0.65rem', fontWeight: 800 }}>{count}</span>
        )}
      </span>
      <span className="material-symbols-outlined" style={{ fontSize: 16, color: '#5a5c5c', fontVariationSettings: "'FILL' 0, 'wght' 400" }}>
        {isOpen ? 'expand_less' : 'expand_more'}
      </span>
    </div>
  );
}

function SidebarInlineSearch({
  placeholder, value, onChange, onClear,
}: {
  placeholder: string;
  value: string;
  onChange: (val: string) => void;
  onClear: () => void;
}) {
  return (
    <div style={{ position: 'relative', marginBottom: 10 }}>
      <span className="material-symbols-outlined" style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', fontSize: 14, color: '#acadad', pointerEvents: 'none' }}>search</span>
      <input
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={e => onChange(e.target.value)}
        onClick={e => e.stopPropagation()}
        style={{ width: '100%', border: '1px solid #e7e8e8', borderRadius: 8, padding: '6px 24px 6px 28px', fontSize: '0.8rem', outline: 'none', fontFamily: 'Inter, sans-serif', color: '#2d2f2f', background: '#fafafa' }}
        onFocus={e => { e.currentTarget.style.borderColor = '#FFC107'; }}
        onBlur={e => { e.currentTarget.style.borderColor = '#e7e8e8'; }}
      />
      {value && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onClear(); }}
          style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#acadad', fontSize: 14, padding: 0, lineHeight: 1 }}
        >
          ×
        </button>
      )}
    </div>
  );
}

function SidebarCheckboxGroup({
  items, activeVals, onSelect, onShowMore: onMore,
}: {
  items: Array<{ value: string; label: string }>;
  activeVals: string[];
  onSelect: (v: string) => void;
  onShowMore?: () => void;
}) {
  const displayItems = items.slice(0, 8);
  const remaining = items.length - 8;
  return (
    <div>
      {displayItems.map(item => (
        <div key={item.value} className="em-checkbox-item" onClick={() => onSelect(item.value)}>
          <div className={`em-checkbox ${activeVals.includes(item.value) ? 'active' : ''}`}>
            {activeVals.includes(item.value) && <div className="em-checkbox-inner" />}
          </div>
          <span className={`em-label-text ${activeVals.includes(item.value) ? 'active' : ''}`}>{item.label}</span>
        </div>
      ))}
      {onMore && remaining > 0 && (
        <button className="em-more-link" onClick={(e) => { e.stopPropagation(); onMore(); }}>
          + {remaining} more
        </button>
      )}
    </div>
  );
}
// Gemini-B1_2026-11-28 END

// Gemini-B2_2026-11-28 START
function LocationFilterPicklist({
  placeholder,
  options,
  selectedValues,
  onToggleOption,
  onClearAll,
}: {
  placeholder: string;
  options: string[];
  selectedValues: string[];
  onToggleOption: (val: string) => void;
  onClearAll: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const q = query.trim().toLowerCase();
  const filteredOptions = (() => {
    if (!q) return options;
    const startsWith: string[] = [];
    const contains: string[] = [];
    for (const opt of options) {
      const lower = opt.toLowerCase();
      if (lower.startsWith(q)) startsWith.push(opt);
      else if (lower.includes(q)) contains.push(opt);
    }
    return [...startsWith, ...contains];
  })();

  const closedLabel = selectedValues.length === 1
    ? selectedValues[0]
    : (selectedValues.length > 1 ? `${selectedValues.length} selected` : '');

  const visibleOptions = filteredOptions.slice(0, 200);

  return (
    <div ref={containerRef} style={{ position: 'relative' }}>
      <div style={{ position: 'relative' }}>
        <span
          className="material-symbols-outlined"
          style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', fontSize: 14, color: '#acadad', pointerEvents: 'none' }}
        >
          search
        </span>
        <input
          type="text"
          placeholder={placeholder}
          value={isOpen ? query : closedLabel}
          autoComplete="off"
          onFocus={(e) => {
            setQuery('');
            setIsOpen(true);
            e.currentTarget.style.borderColor = '#FFC107';
          }}
          onBlur={(e) => {
            e.currentTarget.style.borderColor = '#e7e8e8';
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (!isOpen) {
              setQuery('');
              setIsOpen(true);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setIsOpen(false);
              setQuery('');
            }
          }}
          style={{
            width: '100%',
            border: '1px solid #e7e8e8',
            borderRadius: 8,
            padding: '7px 44px 7px 28px',
            fontSize: '0.8rem',
            outline: 'none',
            fontFamily: 'Inter, sans-serif',
            color: '#2d2f2f',
            background: '#fafafa',
          }}
        />
        {(query || selectedValues.length > 0) && (
          <button
            type="button"
            title={query ? 'Clear search' : 'Clear selection'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              if (query) {
                setQuery('');
              } else {
                onClearAll();
                setIsOpen(false);
              }
            }}
            style={{
              position: 'absolute',
              right: 24,
              top: '50%',
              transform: 'translateY(-50%)',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: '#acadad',
              fontSize: 14,
              padding: 0,
              lineHeight: 1,
            }}
          >
            ×
          </button>
        )}
        <button
          type="button"
          aria-label="Toggle location dropdown"
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation();
            setIsOpen((prev) => {
              const next = !prev;
              if (next) setQuery('');
              return next;
            });
          }}
          style={{
            position: 'absolute',
            right: 6,
            top: '50%',
            transform: 'translateY(-50%)',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            color: '#5a5c5c',
            padding: 0,
            display: 'flex',
            alignItems: 'center',
          }}
        >
          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
            {isOpen ? 'expand_less' : 'expand_more'}
          </span>
        </button>
      </div>

      {selectedValues.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 7 }}>
          {selectedValues.map((val) => (
            <span
              key={val}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                background: '#fff8e1',
                border: '1px solid #FFC107',
                color: '#3d2b00',
                borderRadius: 9999,
                padding: '2px 8px',
                fontSize: '0.72rem',
                fontWeight: 600,
              }}
            >
              {val}
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onToggleOption(val); }}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#78350f', fontSize: 13, padding: 0, lineHeight: 1 }}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      {isOpen && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            left: 0,
            right: 0,
            background: '#fff',
            border: '1px solid #e7e8e8',
            borderRadius: 8,
            zIndex: 50,
            maxHeight: 220,
            overflowY: 'auto',
            boxShadow: '0 8px 20px rgba(0,0,0,0.1)',
          }}
        >
          {visibleOptions.length > 0 ? visibleOptions.map((opt) => {
            const isSelected = selectedValues.some(v => v.toLowerCase() === opt.toLowerCase());
            return (
              <div
                key={opt}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onToggleOption(opt)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '7px 10px',
                  cursor: 'pointer',
                  fontSize: '0.8rem',
                  fontWeight: isSelected ? 700 : 500,
                  background: isSelected ? '#fff8e1' : '#fff',
                  color: '#2d2f2f',
                  borderBottom: '1px solid #f4f4f5',
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{opt}</span>
                {isSelected && (
                  <span className="material-symbols-outlined" style={{ fontSize: 15, color: '#ef4444', flexShrink: 0 }}>check</span>
                )}
              </div>
            );
          }) : (
            <div style={{ padding: '10px 12px', fontSize: '0.78rem', color: '#acadad', textAlign: 'center' }}>
              No matches found
            </div>
          )}
          {filteredOptions.length > 200 && (
            <div style={{ padding: '6px 10px', fontSize: '0.7rem', color: '#5a5c5c', background: '#fafafa', textAlign: 'center', borderTop: '1px solid #f1f5f9' }}>
              Showing first 200 of {filteredOptions.length} — type to narrow
            </div>
          )}
        </div>
      )}
    </div>
  );
}
// Gemini-B2_2026-11-28 END

// Gemini-B6_2026-12-20 START
function resolveNumericAttrBounds(
  attr: DynamicAttribute,
  apiRange?: { min: number; max: number; data_min?: number | null; data_max?: number | null }
): { min: number; max: number } {
  const hasAttrMin = attr.min_value !== null && attr.min_value !== undefined && !Number.isNaN(Number(attr.min_value));
  const hasAttrMax = attr.max_value !== null && attr.max_value !== undefined && !Number.isNaN(Number(attr.max_value));
  if (hasAttrMin || hasAttrMax) {
    const minVal = hasAttrMin ? Number(attr.min_value) : 0;
    const maxVal = hasAttrMax ? Number(attr.max_value) : (apiRange?.max ?? Math.max(minVal + 100, 100));
    return maxVal > minVal ? { min: minVal, max: maxVal } : { min: minVal, max: minVal + 10 };
  }

  const lower = (attr.name || '').toLowerCase();
  if (lower.includes('height')) return { min: 12, max: 96 };
  if (lower.includes('chest') || lower.includes('bust')) return { min: 18, max: 70 };
  if (lower.includes('waist')) return { min: 18, max: 65 };
  if (lower.includes('hip')) return { min: 20, max: 75 };
  if (lower.includes('inseam')) return { min: 10, max: 48 };
  if (lower.includes('sleeve')) return { min: 3, max: 40 };
  if (lower.includes('shoulder')) return { min: 8, max: 36 };

  if (apiRange && Number.isFinite(apiRange.min) && Number.isFinite(apiRange.max) && apiRange.max > apiRange.min) {
    return { min: apiRange.min, max: Math.min(apiRange.max, 1000) };
  }
  return { min: 0, max: 100 };
}

function NumericSpecRangeSlider({
  attr,
  apiRange,
  currentValue,
  onCommit,
}: {
  attr: DynamicAttribute;
  apiRange?: { min: number; max: number; data_min?: number | null; data_max?: number | null };
  currentValue?: SpecFilterValue;
  onCommit: (minStr: string, maxStr: string) => void;
}) {
  const { min: boundMin, max: boundMax } = resolveNumericAttrBounds(attr, apiRange);
  const committedRange =
    currentValue && !Array.isArray(currentValue) && typeof currentValue === 'object' && !('text' in currentValue)
      ? currentValue
      : undefined;
  const legacySingle = Array.isArray(currentValue) && currentValue.length > 0 ? currentValue[0] : '';

  const committedMinStr = committedRange?.min ?? legacySingle ?? '';
  const committedMaxStr = committedRange?.max ?? legacySingle ?? '';

  const [draftMin, setDraftMin] = useState(committedMinStr);
  const [draftMax, setDraftMax] = useState(committedMaxStr);

  useEffect(() => {
    setDraftMin(committedMinStr);
    setDraftMax(committedMaxStr);
  }, [committedMinStr, committedMaxStr]);

  const step = boundMax - boundMin <= 20 ? 0.5 : 1;
  const rawMin = draftMin !== '' && !Number.isNaN(Number(draftMin)) ? Number(draftMin) : boundMin;
  const rawMax = draftMax !== '' && !Number.isNaN(Number(draftMax)) ? Number(draftMax) : boundMax;
  const curMin = Math.max(boundMin, Math.min(rawMin, boundMax - step));
  const curMax = Math.min(boundMax, Math.max(rawMax, curMin + step));
  const span = Math.max(boundMax - boundMin, 1);
  const leftPct = ((curMin - boundMin) / span) * 100;
  const rightPct = ((curMax - boundMin) / span) * 100;

  const commitValues = (minStr: string, maxStr: string) => {
    const cleanMin = minStr.trim();
    const cleanMax = maxStr.trim();
    if (cleanMin === '' && cleanMax === '') {
      onCommit('', '');
      return;
    }
    let nextMin = cleanMin !== '' ? Math.max(boundMin, Math.min(Number(cleanMin), boundMax)) : boundMin;
    let nextMax = cleanMax !== '' ? Math.min(boundMax, Math.max(Number(cleanMax), boundMin)) : boundMax;
    if (nextMin > nextMax) {
      [nextMin, nextMax] = [nextMax, nextMin];
    }
    onCommit(String(nextMin), String(nextMax));
  };

  return (
    <div>
      <div style={{ position: 'relative', height: 28, marginBottom: 10 }}>
        <div style={{ position: 'absolute', top: '50%', transform: 'translateY(-50%)', height: 4, width: '100%', borderRadius: 9999, background: '#e7e8e8' }} />
        <div style={{ position: 'absolute', top: '50%', transform: 'translateY(-50%)', height: 4, borderRadius: 9999, background: '#ef4444', left: `${leftPct}%`, right: `${100 - rightPct}%` }} />
        <input
          type="range"
          className="dual-range-thumb"
          style={{ zIndex: curMin >= curMax - step ? 5 : 3 }}
          min={boundMin}
          max={boundMax}
          step={step}
          value={curMin}
          onChange={(e) => {
            const val = Math.min(Number(e.target.value), curMax - step);
            setDraftMin(String(val));
          }}
          onMouseUp={() => commitValues(String(curMin), draftMax === '' ? String(boundMax) : String(curMax))}
          onTouchEnd={() => commitValues(String(curMin), draftMax === '' ? String(boundMax) : String(curMax))}
        />
        <input
          type="range"
          className="dual-range-thumb"
          style={{ zIndex: 4 }}
          min={boundMin}
          max={boundMax}
          step={step}
          value={curMax}
          onChange={(e) => {
            const val = Math.max(Number(e.target.value), curMin + step);
            setDraftMax(String(val));
          }}
          onMouseUp={() => commitValues(draftMin === '' ? String(boundMin) : String(curMin), String(curMax))}
          onTouchEnd={() => commitValues(draftMin === '' ? String(boundMin) : String(curMin), String(curMax))}
        />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: '#5a5c5c', marginBottom: 8, fontWeight: 600 }}>
        <span>{curMin}</span>
        <span>{curMax}</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <input
          type="number"
          className="em-price-inp"
          style={{ paddingLeft: 10, border: '1px solid #e7e8e8' }}
          placeholder={`Min (${boundMin})`}
          min={boundMin}
          max={boundMax}
          step={step}
          value={draftMin}
          onChange={(e) => setDraftMin(e.target.value)}
          onBlur={() => commitValues(draftMin, draftMax)}
          onKeyDown={(e) => e.key === 'Enter' && commitValues(draftMin, draftMax)}
        />
        <span style={{ color: '#acadad', fontSize: '0.75rem', fontWeight: 700 }}>—</span>
        <input
          type="number"
          className="em-price-inp"
          style={{ paddingLeft: 10, border: '1px solid #e7e8e8' }}
          placeholder={`Max (${boundMax})`}
          min={boundMin}
          max={boundMax}
          step={step}
          value={draftMax}
          onChange={(e) => setDraftMax(e.target.value)}
          onBlur={() => commitValues(draftMin, draftMax)}
          onKeyDown={(e) => e.key === 'Enter' && commitValues(draftMin, draftMax)}
        />
      </div>
    </div>
  );
}

function TextSpecFilterInput({
  attrName,
  currentValue,
  onCommit,
}: {
  attrName: string;
  currentValue?: SpecFilterValue;
  onCommit: (val: string) => void;
}) {
  const committed =
    currentValue && !Array.isArray(currentValue) && typeof currentValue === 'object' && 'text' in currentValue
      ? currentValue.text
      : (Array.isArray(currentValue) ? (currentValue[0] || '') : '');
  const [draft, setDraft] = useState(committed);

  useEffect(() => {
    setDraft(committed);
  }, [committed]);

  return (
    <input
      type="text"
      className="em-price-inp"
      style={{ border: '1px solid #acadad', borderRadius: 10, paddingLeft: 12 }}
      placeholder={`Search ${attrName}…`}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== committed) onCommit(draft);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onCommit(draft);
      }}
    />
  );
}
// Gemini-B6_2026-12-20 END

function EliteSidebar({
  filters, priceInput, setPriceInput, filterOptions, dynamicAttrs,
  visibleProductTypes, sidebarCategories, sidebarSubCategories,
  setFilter, onClearLocation, setSpecFilter, setSpecRangeFilter, setSpecTextFilter, applyPriceFilter,
  clearAllFilters, activeChips, onShowMore, listingTypes = [], activeType, onTypeChange,
}: EliteSidebarProps) {
  // Gemini-F1_2026-11-28 START
  // const [open, setOpen] = useState<Record<string, boolean>>({
  //   listingType: true, productType: true, category: true, subCategory: true,
  //   gender: true, color: true, brand: true, originalBrand: true, price: true, size: false,
  // });
  const [open, setOpen] = useState<Record<string, boolean>>({
    dealType: true, state: true, city: true,
    listingType: true, productType: true, category: true, subCategory: true,
    gender: true, color: true, brand: true, originalBrand: true, price: true, size: false,
  });
  // Gemini-F1_2026-11-28 END
  const toggle = (k: string) => setOpen(p => ({ ...p, [k]: !p[k] }));

  const [sectionSearch, setSectionSearch] = useState<Record<string, string>>({});
  const setSSearch = (section: string, val: string) => setSectionSearch(p => ({ ...p, [section]: val }));
  const getSSearch = (section: string) => sectionSearch[section] || '';

  // Gemini-B1_2026-11-28 START
  // const SectionTitle = ({ id, label, count }: { id: string; label: string; count?: number }) => (
  //   <div
  //     className="em-filter-title"
  //     onClick={() => toggle(id)}
  //     style={{ cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: open[id] ? 10 : 0 }}
  //   >
  //     <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
  //       {label}
  //       {count !== undefined && count > 0 && (
  //         <span style={{ background: '#FFC107', color: '#3d2b00', borderRadius: 9999, padding: '1px 7px', fontSize: '0.65rem', fontWeight: 800 }}>{count}</span>
  //       )}
  //     </span>
  //     <span className="material-symbols-outlined" style={{ fontSize: 16, color: '#5a5c5c', fontVariationSettings: "'FILL' 0, 'wght' 400" }}>
  //       {open[id] ? 'expand_less' : 'expand_more'}
  //     </span>
  //   </div>
  // );
  //
  // const InlineSearch = ({ section, placeholder }: { section: string; placeholder: string }) => (
  //   <div style={{ position: 'relative', marginBottom: 10 }}>
  //     <span className="material-symbols-outlined" style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', fontSize: 14, color: '#acadad', pointerEvents: 'none' }}>search</span>
  //     <input
  //       type="text"
  //       placeholder={placeholder}
  //       value={getSSearch(section)}
  //       onChange={e => setSSearch(section, e.target.value)}
  //       onClick={e => e.stopPropagation()}
  //       style={{ width: '100%', border: '1px solid #e7e8e8', borderRadius: 8, padding: '6px 10px 6px 28px', fontSize: '0.8rem', outline: 'none', fontFamily: 'Inter, sans-serif', color: '#2d2f2f', background: '#fafafa' }}
  //       onFocus={e => { e.currentTarget.style.borderColor = '#FFC107'; }}
  //       onBlur={e => { e.currentTarget.style.borderColor = '#e7e8e8'; }}
  //     />
  //     {getSSearch(section) && (
  //       <button onClick={() => setSSearch(section, '')} style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#acadad', fontSize: 14, padding: 0, lineHeight: 1 }}>×</button>
  //     )}
  //   </div>
  // );
  //
  // const CheckboxGroup = ({
  //   items, activeVals, onSelect, onShowMore: onMore,
  // }: {
  //   items: Array<{ value: string; label: string }>;
  //   activeVals: string[];
  //   onSelect: (v: string) => void;
  //   onShowMore?: () => void;
  // }) => {
  //   const displayItems = items.slice(0, 8);
  //   const remaining = items.length - 8;
  //   return (
  //     <div>
  //       {displayItems.map(item => (
  //         <div key={item.value} className="em-checkbox-item" onClick={() => onSelect(item.value)}>
  //           <div className={`em-checkbox ${activeVals.includes(item.value) ? 'active' : ''}`}>
  //             {activeVals.includes(item.value) && <div className="em-checkbox-inner" />}
  //           </div>
  //           <span className={`em-label-text ${activeVals.includes(item.value) ? 'active' : ''}`}>{item.label}</span>
  //         </div>
  //       ))}
  //       {onMore && remaining > 0 && (
  //         <button className="em-more-link" onClick={(e) => { e.stopPropagation(); onMore(); }}>
  //           + {remaining} more
  //         </button>
  //       )}
  //     </div>
  //   );
  // };
  // Gemini-B1_2026-11-28 END

  // Gemini-F1_2026-11-28 START
  // const filterBySearch = (items: Array<{ value: string; label: string }>, section: string) => {
  //   const q = getSSearch(section).toLowerCase();
  //   return q ? items.filter(i => i.label.toLowerCase().includes(q)) : items;
  // };
  const filterBySearch = (items: Array<{ value: string; label: string }>, section: string) => {
    const q = getSSearch(section).trim().toLowerCase();
    if (!q) return items;
    const startsWith: Array<{ value: string; label: string }> = [];
    const contains: Array<{ value: string; label: string }> = [];
    for (const item of items) {
      const lower = item.label.toLowerCase();
      if (lower.startsWith(q)) startsWith.push(item);
      else if (lower.includes(q)) contains.push(item);
    }
    return [...startsWith, ...contains];
  };

  const masterStates = filterOptions?.locations?.states || [];
  const masterStateCities = filterOptions?.locations?.state_cities || {};
  const availableCities = (() => {
    const set = new Map<string, string>();
    const sourceStates = filters.states.length > 0 ? filters.states : Object.keys(masterStateCities);
    for (const st of sourceStates) {
      const list = masterStateCities[st] || [];
      for (const ct of list) {
        const key = ct.toLowerCase();
        if (!set.has(key)) set.set(key, ct);
      }
    }
    for (const selCt of filters.cities) {
      const key = selCt.toLowerCase();
      if (!set.has(key)) set.set(key, selCt);
    }
    return Array.from(set.values()).sort((a, b) => a.localeCompare(b));
  })();
  // Gemini-F1_2026-11-28 END

  return (
    <div>
      {/* Sidebar Ad */}
      <div className="mt-4 pt-3 border-top">
        <AdBanner position="sidebar" page="browse" />
      </div>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #acadad', paddingBottom: 16, marginBottom: 8 }}>
        <strong className="em-heading" style={{ fontFamily: "'Maven Pro', sans-serif", fontSize: '16px', fontWeight: 800, letterSpacing: '0.1em', color: '#0c0f0f', textTransform: 'uppercase' }}>
          FILTERS
        </strong>
        <button
          onClick={clearAllFilters}
          className='font-bold!'
          style={{ fontFamily: "'Maven Pro', sans-serif", background: 'none', border: 'none', color: '#ef4444', fontSize: '13px', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.1em', cursor: 'pointer' }}
        >
          CLEAR ALL
        </button>
      </div>

      {/* Gemini-F1_2026-11-28 START */}
      {/* ── 1. Sell & Rent ── */}
      <div className="em-sidebar-section">
        {/* Gemini-B1_2026-11-28 START */}
        {/* <SectionTitle id="dealType" label="Sell & Rent" count={filters.dealTypes.length} /> */}
        {/* Gemini-B7_2026-12-25 START */}
        {/* OLD CODE — retained for reference: <SidebarSectionTitle id="dealType" label="Sell & Rent" count={filters.dealTypes.length} isOpen={!!open.dealType} onToggle={toggle} /> */}
        <SidebarSectionTitle id="dealType" label="Buy & Rent" count={filters.dealTypes.length} isOpen={!!open.dealType} onToggle={toggle} />
        {/* Gemini-B7_2026-12-25 END */}
        {/* {open.dealType && (
          <CheckboxGroup
            items={
              (filterOptions?.deal_types && filterOptions.deal_types.length > 0)
                ? filterOptions.deal_types.map(d => ({ value: d.value, label: d.label }))
                : [{ value: 'sell', label: 'Sell' }, { value: 'rent', label: 'Rent' }]
            }
            activeVals={filters.dealTypes}
            onSelect={(v) => setFilter('dealTypes', v)}
          />
        )} */}
        {open.dealType && (
          <SidebarCheckboxGroup
            items={
              (filterOptions?.deal_types && filterOptions.deal_types.length > 0)
                ? filterOptions.deal_types.map(d => ({ value: d.value, label: d.label }))
                /* Gemini-B7_2026-12-25 START */
                /* OLD CODE — retained for reference: : [{ value: 'sell', label: 'Sell' }, { value: 'rent', label: 'Rent' }] */
                : [{ value: 'sell', label: 'Buy' }, { value: 'rent', label: 'Rent' }]
                /* Gemini-B7_2026-12-25 END */
            }
            activeVals={filters.dealTypes}
            onSelect={(v) => setFilter('dealTypes', v)}
          />
        )}
        {/* Gemini-B1_2026-11-28 END */}
      </div>

      {/* ── 2. State (searchable picklist from F2 allowed_locations + approved products) ── */}
      {masterStates.length > 0 && (
        <div className="em-sidebar-section">
          {/* Gemini-B1_2026-11-28 */}
          {/* <SectionTitle id="state" label="State" count={filters.states.length} /> */}
          <SidebarSectionTitle id="state" label="State" count={filters.states.length} isOpen={!!open.state} onToggle={toggle} />
          {/* Gemini-B2_2026-11-28 START */}
          {/* {open.state && (
            <>
              <InlineSearch section="state" placeholder="Search state…" />
              <CheckboxGroup
                items={filterBySearch(masterStates.map(s => ({ value: s, label: s })), 'state')}
                activeVals={filters.states}
                onSelect={(v) => setFilter('states', v)}
                onShowMore={masterStates.length > 8 ? () => onShowMore({
                  type: 'state', title: 'STATES',
                  items: masterStates.map(s => ({ id: s, name: s })),
                  selectedIds: filters.states,
                }) : undefined}
              />
            </>
          )} */}
          {open.state && (
            <LocationFilterPicklist
              placeholder="Search state…"
              options={masterStates}
              selectedValues={filters.states}
              onToggleOption={(v) => setFilter('states', v)}
              onClearAll={() => {
                if (onClearLocation) onClearLocation('states');
              }}
            />
          )}
          {/* Gemini-B2_2026-11-28 END */}
        </div>
      )}

      {/* ── 3. City (searchable picklist, cascaded by selected State) ── */}
      {availableCities.length > 0 && (
        <div className="em-sidebar-section">
          {/* Gemini-B1_2026-11-28 */}
          {/* <SectionTitle id="city" label="City" count={filters.cities.length} /> */}
          <SidebarSectionTitle id="city" label="City" count={filters.cities.length} isOpen={!!open.city} onToggle={toggle} />
          {/* Gemini-B2_2026-11-28 START */}
          {/* {open.city && (
            <>
              <InlineSearch section="city" placeholder="Search city…" />
              <CheckboxGroup
                items={filterBySearch(availableCities.map(c => ({ value: c, label: c })), 'city')}
                activeVals={filters.cities}
                onSelect={(v) => setFilter('cities', v)}
                onShowMore={availableCities.length > 8 ? () => onShowMore({
                  type: 'city', title: 'CITIES',
                  items: availableCities.map(c => ({ id: c, name: c })),
                  selectedIds: filters.cities,
                }) : undefined}
              />
            </>
          )} */}
          {open.city && (
            <LocationFilterPicklist
              placeholder="Search city…"
              options={availableCities}
              selectedValues={filters.cities}
              onToggleOption={(v) => setFilter('cities', v)}
              onClearAll={() => {
                if (onClearLocation) onClearLocation('cities');
              }}
            />
          )}
          {/* Gemini-B2_2026-11-28 END */}
        </div>
      )}
      {/* Gemini-F1_2026-11-28 END */}

      {/* ── 1. Listing Type (listing_types table) ── */}
      {listingTypes.length > 0 && (
        <div className="em-sidebar-section">
          {/* Gemini-B1_2026-11-28 START */}
          {/* <SectionTitle id="listingType" label="Listing Type" /> */}
          <SidebarSectionTitle id="listingType" label="Listing Type" isOpen={!!open.listingType} onToggle={toggle} />
          {open.listingType && (
            <>
              {/* <InlineSearch section="listingType" placeholder="Search listing type…" /> */}
              <SidebarInlineSearch
                placeholder="Search listing type…"
                value={getSSearch('listingType')}
                onChange={v => setSSearch('listingType', v)}
                onClear={() => setSSearch('listingType', '')}
              />
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {filterBySearch(
                  listingTypes.map(t => ({ value: t.type_name, label: t.type_name.charAt(0).toUpperCase() + t.type_name.slice(1) })),
                  'listingType'
                ).map(item => (
                  <button
                    key={item.value}
                    className={`em-filter-pill ${activeType.toLowerCase() === item.value.toLowerCase() ? 'active' : ''}`}
                    onClick={() => onTypeChange(activeType.toLowerCase() === item.value.toLowerCase() ? '' : item.value)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </>
          )}
          {/* Gemini-B1_2026-11-28 END */}
        </div>
      )}

      {/* ── 2. Product Type (product_types table, filtered by listing type) ── */}
      {visibleProductTypes.length > 0 && (
        <div className="em-sidebar-section">
          {/* Gemini-B1_2026-11-28 START */}
          {/* <SectionTitle id="productType" label="Product Type" count={filters.productTypeIds.length} /> */}
          <SidebarSectionTitle id="productType" label="Product Type" count={filters.productTypeIds.length} isOpen={!!open.productType} onToggle={toggle} />
          {open.productType && (
            <>
              {/* <InlineSearch section="productType" placeholder="Search product type…" />
              <CheckboxGroup
                items={filterBySearch(visibleProductTypes.map(pt => ({ value: String(pt.id), label: pt.name })), 'productType')}
                activeVals={filters.productTypeIds}
                onSelect={(v) => setFilter('productTypeIds', v)}
                onShowMore={visibleProductTypes.length > 8 ? () => onShowMore({
                  type: 'productType', title: 'PRODUCT TYPES',
                  items: visibleProductTypes.map(pt => ({ id: pt.id, name: pt.name })),
                  selectedIds: filters.productTypeIds,
                }) : undefined}
              /> */}
              <SidebarInlineSearch
                placeholder="Search product type…"
                value={getSSearch('productType')}
                onChange={v => setSSearch('productType', v)}
                onClear={() => setSSearch('productType', '')}
              />
              <SidebarCheckboxGroup
                items={filterBySearch(visibleProductTypes.map(pt => ({ value: String(pt.id), label: pt.name })), 'productType')}
                activeVals={filters.productTypeIds}
                onSelect={(v) => setFilter('productTypeIds', v)}
                onShowMore={visibleProductTypes.length > 8 ? () => onShowMore({
                  type: 'productType', title: 'PRODUCT TYPES',
                  items: visibleProductTypes.map(pt => ({ id: pt.id, name: pt.name })),
                  selectedIds: filters.productTypeIds,
                }) : undefined}
              />
            </>
          )}
          {/* Gemini-B1_2026-11-28 END */}
        </div>
      )}

      {/* ── 3. Category (categories table, filtered by product type) ── */}
      {sidebarCategories.length > 0 && (
        <div className="em-sidebar-section">
          {/* Gemini-B1_2026-11-28 START */}
          {/* <SectionTitle id="category" label="Category" count={filters.categoryIds.length} /> */}
          <SidebarSectionTitle id="category" label="Category" count={filters.categoryIds.length} isOpen={!!open.category} onToggle={toggle} />
          {open.category && (
            <>
              {/* <InlineSearch section="category" placeholder="Search category…" />
              <CheckboxGroup
                items={filterBySearch(sidebarCategories.map(c => ({ value: String(c.id), label: c.name })), 'category')}
                activeVals={filters.categoryIds}
                onSelect={(v) => setFilter('categoryIds', v)}
                onShowMore={sidebarCategories.length > 8 ? () => onShowMore({
                  type: 'category', title: 'CATEGORIES',
                  items: sidebarCategories.map(c => ({ id: c.id, name: c.name })),
                  selectedIds: filters.categoryIds,
                }) : undefined}
              /> */}
              <SidebarInlineSearch
                placeholder="Search category…"
                value={getSSearch('category')}
                onChange={v => setSSearch('category', v)}
                onClear={() => setSSearch('category', '')}
              />
              <SidebarCheckboxGroup
                items={filterBySearch(sidebarCategories.map(c => ({ value: String(c.id), label: c.name })), 'category')}
                activeVals={filters.categoryIds}
                onSelect={(v) => setFilter('categoryIds', v)}
                onShowMore={sidebarCategories.length > 8 ? () => onShowMore({
                  type: 'category', title: 'CATEGORIES',
                  items: sidebarCategories.map(c => ({ id: c.id, name: c.name })),
                  selectedIds: filters.categoryIds,
                }) : undefined}
              />
            </>
          )}
          {/* Gemini-B1_2026-11-28 END */}
        </div>
      )}

      {/* ── 4. Sub-Category (sub_categories table, filtered by category) ── */}
      {sidebarSubCategories.length > 0 && (
        <div className="em-sidebar-section">
          {/* Gemini-B1_2026-11-28 START */}
          {/* <SectionTitle id="subCategory" label="Sub-Category" count={filters.subCategoryIds.length} /> */}
          <SidebarSectionTitle id="subCategory" label="Sub-Category" count={filters.subCategoryIds.length} isOpen={!!open.subCategory} onToggle={toggle} />
          {open.subCategory && (
            <>
              {/* <InlineSearch section="subCategory" placeholder="Search sub-category…" />
              <CheckboxGroup
                items={filterBySearch(sidebarSubCategories.map(s => ({ value: String(s.id), label: s.name })), 'subCategory')}
                activeVals={filters.subCategoryIds}
                onSelect={(v) => setFilter('subCategoryIds', v)}
                onShowMore={sidebarSubCategories.length > 8 ? () => onShowMore({
                  type: 'subCategory', title: 'SUB-CATEGORIES',
                  items: sidebarSubCategories.map(s => ({ id: s.id, name: s.name })),
                  selectedIds: filters.subCategoryIds,
                }) : undefined}
              /> */}
              <SidebarInlineSearch
                placeholder="Search sub-category…"
                value={getSSearch('subCategory')}
                onChange={v => setSSearch('subCategory', v)}
                onClear={() => setSSearch('subCategory', '')}
              />
              <SidebarCheckboxGroup
                items={filterBySearch(sidebarSubCategories.map(s => ({ value: String(s.id), label: s.name })), 'subCategory')}
                activeVals={filters.subCategoryIds}
                onSelect={(v) => setFilter('subCategoryIds', v)}
                onShowMore={sidebarSubCategories.length > 8 ? () => onShowMore({
                  type: 'subCategory', title: 'SUB-CATEGORIES',
                  items: sidebarSubCategories.map(s => ({ id: s.id, name: s.name })),
                  selectedIds: filters.subCategoryIds,
                }) : undefined}
              />
            </>
          )}
          {/* Gemini-B1_2026-11-28 END */}
        </div>
      )}

      {/* ── 5. Gender ── */}
      {filterOptions && filterOptions.genders.length > 0 && (
        <div className="em-sidebar-section">
          {/* Gemini-B1_2026-11-28 START */}
          {/* <SectionTitle id="gender" label="Gender" count={filters.genders.length} />
          {open.gender && (
            <CheckboxGroup
              items={filterOptions.genders.map(g => ({ value: g.name, label: g.name }))}
              activeVals={filters.genders}
              onSelect={(v) => setFilter('genders', v)}
            />
          )} */}
          <SidebarSectionTitle id="gender" label="Gender" count={filters.genders.length} isOpen={!!open.gender} onToggle={toggle} />
          {open.gender && (
            <SidebarCheckboxGroup
              items={filterOptions.genders.map(g => ({ value: g.name, label: g.name }))}
              activeVals={filters.genders}
              onSelect={(v) => setFilter('genders', v)}
            />
          )}
          {/* Gemini-B1_2026-11-28 END */}
        </div>
      )}

      {/* ── 6. Color ── */}
      {filterOptions && filterOptions.colors.length > 0 && (
        <div className="em-sidebar-section">
          {/* Gemini-B1_2026-11-28 START */}
          {/* <SectionTitle id="color" label="Color" count={filters.colors.length} />
          {open.color && (
            <CheckboxGroup
              items={filterOptions.colors.map(c => ({ value: c.name, label: c.name }))}
              activeVals={filters.colors}
              onSelect={(v) => setFilter('colors', v)}
              onShowMore={() => onShowMore({
                type: 'color', title: 'COLOR',
                items: filterOptions.colors.map(c => ({ id: c.name, name: c.name })),
                selectedIds: filters.colors,
              })}
            />
          )} */}
          <SidebarSectionTitle id="color" label="Color" count={filters.colors.length} isOpen={!!open.color} onToggle={toggle} />
          {open.color && (
            <SidebarCheckboxGroup
              items={filterOptions.colors.map(c => ({ value: c.name, label: c.name }))}
              activeVals={filters.colors}
              onSelect={(v) => setFilter('colors', v)}
              onShowMore={() => onShowMore({
                type: 'color', title: 'COLOR',
                items: filterOptions.colors.map(c => ({ id: c.name, name: c.name })),
                selectedIds: filters.colors,
              })}
            />
          )}
          {/* Gemini-B1_2026-11-28 END */}
        </div>
      )}

      {/* ── 7. Price ── */}
      <div className="em-sidebar-section">
        {/* Gemini-B1_2026-11-28 */}
        {/* <SectionTitle id="price" label="Price" /> */}
        <SidebarSectionTitle id="price" label="Price" isOpen={!!open.price} onToggle={toggle} />
        {open.price && (() => {
          const rangeMin = filterOptions?.price_range?.min_price ?? 0;
          const rangeMax = filterOptions?.price_range?.max_price ?? 100000;
          const step = 100;
          const curMin = Number(priceInput.min) || rangeMin;
          const curMax = Number(priceInput.max) || rangeMax;
          const range = rangeMax - rangeMin || 1;
          const leftPct = ((curMin - rangeMin) / range) * 100;
          const rightPct = ((curMax - rangeMin) / range) * 100;
          return (
            <div>
              {/* Dual-thumb track */}
              <div style={{ position: 'relative', height: 28, marginBottom: 14 }}>
                {/* Grey track */}
                <div style={{ position: 'absolute', top: '50%', transform: 'translateY(-50%)', height: 4, width: '100%', borderRadius: 9999, background: '#e7e8e8' }} />
                {/* Red fill between thumbs */}
                <div style={{ position: 'absolute', top: '50%', transform: 'translateY(-50%)', height: 4, borderRadius: 9999, background: '#ef4444', left: `${leftPct}%`, right: `${100 - rightPct}%` }} />
                {/* Min thumb */}
                <input
                  type="range"
                  className="dual-range-thumb"
                  style={{ zIndex: curMin >= curMax - step ? 5 : 3 }}
                  min={rangeMin} max={rangeMax} step={step}
                  value={curMin}
                  onChange={(e) => {
                    const val = Math.min(Number(e.target.value), curMax - step);
                    setPriceInput({ ...priceInput, min: String(val) });
                  }}
                  onMouseUp={applyPriceFilter}
                  onTouchEnd={applyPriceFilter}
                />
                {/* Max thumb */}
                <input
                  type="range"
                  className="dual-range-thumb"
                  style={{ zIndex: 4 }}
                  min={rangeMin} max={rangeMax} step={step}
                  value={curMax}
                  onChange={(e) => {
                    const val = Math.max(Number(e.target.value), curMin + step);
                    setPriceInput({ ...priceInput, max: String(val) });
                  }}
                  onMouseUp={applyPriceFilter}
                  onTouchEnd={applyPriceFilter}
                />
              </div>
              {/* Price labels above inputs */}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: '#5a5c5c', marginBottom: 8, fontWeight: 600 }}>
                <span>₹{curMin.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                <span>₹{curMax.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
              {/* Min / Max number inputs */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ position: 'relative', flex: 1 }}>
                  <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#5a5c5c', fontSize: '0.75rem' }}>₹</span>
                  <input type="number" className="em-price-inp" placeholder="Min" value={priceInput.min}
                    onChange={(e) => setPriceInput({ ...priceInput, min: e.target.value })}
                    onBlur={applyPriceFilter} onKeyDown={(e) => e.key === 'Enter' && applyPriceFilter()} min={rangeMin}
                    style={{ border: '1px solid #e7e8e8' }}
                    onFocus={(e) => { e.currentTarget.style.border = '1px solid #FFC107'; }}
                    onBlurCapture={(e) => { e.currentTarget.style.border = '1px solid #e7e8e8'; }}
                  />
                </div>
                <span style={{ color: '#acadad', fontSize: '0.75rem', fontWeight: 700 }}>—</span>
                <div style={{ position: 'relative', flex: 1 }}>
                  <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#5a5c5c', fontSize: '0.75rem' }}>₹</span>
                  <input type="number" className="em-price-inp" placeholder="Max" value={priceInput.max}
                    onChange={(e) => setPriceInput({ ...priceInput, max: e.target.value })}
                    onBlur={applyPriceFilter} onKeyDown={(e) => e.key === 'Enter' && applyPriceFilter()} min={rangeMin}
                    style={{ border: '1px solid #e7e8e8' }}
                    onFocus={(e) => { e.currentTarget.style.border = '1px solid #FFC107'; }}
                    onBlurCapture={(e) => { e.currentTarget.style.border = '1px solid #e7e8e8'; }}
                  />
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      {/* ── 8. Brand ── */}
      {filterOptions && filterOptions.brands.length > 0 && (
        <div className="em-sidebar-section">
          {/* Gemini-B1_2026-11-28 START */}
          {/* <SectionTitle id="brand" label="Brand" count={filters.brandIds.length} /> */}
          <SidebarSectionTitle id="brand" label="Brand" count={filters.brandIds.length} isOpen={!!open.brand} onToggle={toggle} />
          {open.brand && (
            <>
              {/* <InlineSearch section="brand" placeholder="Search brand…" />
              <CheckboxGroup
                items={filterBySearch(filterOptions.brands.map(b => ({ value: String(b.id), label: b.brand_name })), 'brand')}
                activeVals={filters.brandIds}
                onSelect={(v) => setFilter('brandIds', v)}
                onShowMore={() => onShowMore({
                  type: 'brand', title: 'BRAND',
                  items: filterOptions.brands.map(b => ({ id: b.id, name: b.brand_name })),
                  selectedIds: filters.brandIds,
                })}
              /> */}
              <SidebarInlineSearch
                placeholder="Search brand…"
                value={getSSearch('brand')}
                onChange={v => setSSearch('brand', v)}
                onClear={() => setSSearch('brand', '')}
              />
              <SidebarCheckboxGroup
                items={filterBySearch(filterOptions.brands.map(b => ({ value: String(b.id), label: b.brand_name })), 'brand')}
                activeVals={filters.brandIds}
                onSelect={(v) => setFilter('brandIds', v)}
                onShowMore={() => onShowMore({
                  type: 'brand', title: 'BRAND',
                  items: filterOptions.brands.map(b => ({ id: b.id, name: b.brand_name })),
                  selectedIds: filters.brandIds,
                })}
              />
            </>
          )}
          {/* Gemini-B1_2026-11-28 END */}
        </div>
      )}

      {/* ── 9. Original Brand ── */}
      {filterOptions && filterOptions.original_brands?.length > 0 && (
        <div className="em-sidebar-section">
          {/* Gemini-B1_2026-11-28 START */}
          {/* <SectionTitle id="originalBrand" label="Original Brand" count={filters.originalBrandIds.length} /> */}
          <SidebarSectionTitle id="originalBrand" label="Original Brand" count={filters.originalBrandIds.length} isOpen={!!open.originalBrand} onToggle={toggle} />
          {open.originalBrand && (
            <>
              {/* <InlineSearch section="originalBrand" placeholder="Search original brand…" />
              <CheckboxGroup
                items={filterBySearch(filterOptions.original_brands.map(b => ({ value: String(b.id), label: b.brand_name })), 'originalBrand')}
                activeVals={filters.originalBrandIds}
                onSelect={(v) => setFilter('originalBrandIds', v)}
                onShowMore={() => onShowMore({
                  type: 'brand', title: 'ORIGINAL BRAND',
                  items: filterOptions.original_brands.map(b => ({ id: b.id, name: b.brand_name })),
                  selectedIds: filters.originalBrandIds,
                })}
              /> */}
              <SidebarInlineSearch
                placeholder="Search original brand…"
                value={getSSearch('originalBrand')}
                onChange={v => setSSearch('originalBrand', v)}
                onClear={() => setSSearch('originalBrand', '')}
              />
              <SidebarCheckboxGroup
                items={filterBySearch(filterOptions.original_brands.map(b => ({ value: String(b.id), label: b.brand_name })), 'originalBrand')}
                activeVals={filters.originalBrandIds}
                onSelect={(v) => setFilter('originalBrandIds', v)}
                onShowMore={() => onShowMore({
                  type: 'brand', title: 'ORIGINAL BRAND',
                  items: filterOptions.original_brands.map(b => ({ id: b.id, name: b.brand_name })),
                  selectedIds: filters.originalBrandIds,
                })}
              />
            </>
          )}
          {/* Gemini-B1_2026-11-28 END */}
        </div>
      )}

      {/* ── 10. Dynamic Attributes (from field_config of selected level) ── */}
      {/* Controlled by NEXT_PUBLIC_SIDEBAR_ATTR_TYPES env var.             */}
      {/* RENDER_STRATEGY handles type aliases (dropdown → picklist, etc.)  */}
      {dynamicAttrs
        .filter(attr => {
          // Normalise: missing type defaults to 'picklist'
          const normalised = resolveAttrType(attr.type);
          // The env allowlist is checked against the RAW type string too,
          // so both "picklist" and its aliases (dropdown, select…) are
          // accepted when the env var lists any of them.
          const rawKey = (attr.type || 'picklist').toLowerCase();
          return SIDEBAR_ATTR_TYPES.has(rawKey) || SIDEBAR_ATTR_TYPES.has(normalised);
        })
        .map((attr) => {
          const renderAs = resolveAttrType(attr.type);
          const opts = Array.isArray(attr.options)
            ? attr.options
            : (typeof attr.options === 'string'
              ? attr.options.split(',').map(s => s.trim()).filter(Boolean)
              : []);
          const section = `dyn_${attr.name}`;

          /* ── picklist / dropdown / select: checkbox list ── */
          if (renderAs === 'picklist') {
            const allItems = opts.map((o: string) => ({ value: o, label: o }));
            const filtered = filterBySearch(allItems, section);
            // Gemini-B6_2026-12-20 START
            const specPicklistVals = Array.isArray(filters.specs[attr.name]) ? (filters.specs[attr.name] as string[]) : [];
            // Gemini-B6_2026-12-20 END
            return (
              <div key={attr.name} className="em-sidebar-section">
                {/* Gemini-B1_2026-11-28 START */}
                {/* <SectionTitle id={section} label={attr.name} count={(filters.specs[attr.name] || []).length} /> */}
                <SidebarSectionTitle id={section} label={attr.name} count={specPicklistVals.length} isOpen={open[section] !== false} onToggle={toggle} />
                {open[section] !== false && opts.length > 0 && (
                  <>
                    {/* <InlineSearch section={section} placeholder={`Search ${attr.name}…`} />
                    <CheckboxGroup
                      items={filtered}
                      activeVals={filters.specs[attr.name] || []}
                      onSelect={(v) => setSpecFilter(attr.name, v)}
                      onShowMore={() => onShowMore({
                        type: 'spec', title: attr.name, specKey: attr.name,
                        items: opts.map(o => ({ id: o, name: o })),
                        selectedIds: filters.specs[attr.name] || [],
                      })}
                    /> */}
                    <SidebarInlineSearch
                      placeholder={`Search ${attr.name}…`}
                      value={getSSearch(section)}
                      onChange={v => setSSearch(section, v)}
                      onClear={() => setSSearch(section, '')}
                    />
                    <SidebarCheckboxGroup
                      items={filtered}
                      activeVals={specPicklistVals}
                      onSelect={(v) => setSpecFilter(attr.name, v)}
                      onShowMore={() => onShowMore({
                        type: 'spec', title: attr.name, specKey: attr.name,
                        items: opts.map(o => ({ id: o, name: o })),
                        selectedIds: specPicklistVals,
                      })}
                    />
                  </>
                )}
                {/* Gemini-B1_2026-11-28 END */}
              </div>
            );
          }

          /* ── text / string: free-text input ── */
          if (renderAs === 'text') {
            // Gemini-B6_2026-12-20 START
            // OLD CODE — retained for reference
            // return (
            //   <div key={attr.name} className="em-sidebar-section">
            //     <SidebarSectionTitle id={section} label={attr.name} count={(filters.specs[attr.name] || []).length} isOpen={open[section] !== false} onToggle={toggle} />
            //     {open[section] !== false && (
            //       <input
            //         type="text"
            //         className="em-price-inp"
            //         style={{ border: '1px solid #acadad', borderRadius: 10, paddingLeft: 12 }}
            //         placeholder={`Search ${attr.name}…`}
            //         value={filters.specs[attr.name]?.[0] || ''}
            //         onChange={(e) => setSpecFilter(attr.name, e.target.value)}
            //       />
            //     )}
            //   </div>
            // );
            const isTextActive = Boolean(filters.specs[attr.name]);
            return (
              <div key={attr.name} className="em-sidebar-section">
                <SidebarSectionTitle id={section} label={attr.name} count={isTextActive ? 1 : 0} isOpen={open[section] !== false} onToggle={toggle} />
                {open[section] !== false && (
                  <TextSpecFilterInput
                    attrName={attr.name}
                    currentValue={filters.specs[attr.name]}
                    onCommit={(val) => setSpecTextFilter(attr.name, val)}
                  />
                )}
              </div>
            );
            // Gemini-B6_2026-12-20 END
          }

          /* ── numeric / number / range: logical min-max range slider ── */
          if (renderAs === 'numeric') {
            // Gemini-B6_2026-12-20 START
            // OLD CODE — retained for reference
            // const numMin = 0;
            // const numMax = 100000;
            // const step = 1;
            // const curVal = Number(filters.specs[attr.name]?.[0]) || numMin;
            // return (
            //   <div key={attr.name} className="em-sidebar-section">
            //     <SidebarSectionTitle id={section} label={attr.name} count={(filters.specs[attr.name] || []).length} isOpen={open[section] !== false} onToggle={toggle} />
            //     {open[section] !== false && (
            //       <div>
            //         <input
            //           type="range"
            //           className="em-range"
            //           min={numMin} max={numMax} step={step}
            //           value={curVal}
            //           onChange={(e) => setSpecFilter(attr.name, e.target.value)}
            //         />
            //         <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: '#5a5c5c', fontWeight: 600 }}>
            //           <span>{numMin}</span>
            //           <span style={{ fontWeight: 800, color: '#0c0f0f' }}>{curVal}</span>
            //           <span>{numMax}</span>
            //         </div>
            //       </div>
            //     )}
            //   </div>
            // );
            const isRangeActive = Boolean(filters.specs[attr.name]);
            return (
              <div key={attr.name} className="em-sidebar-section">
                <SidebarSectionTitle id={section} label={attr.name} count={isRangeActive ? 1 : 0} isOpen={open[section] !== false} onToggle={toggle} />
                {open[section] !== false && (
                  <NumericSpecRangeSlider
                    attr={attr}
                    apiRange={filterOptions?.spec_ranges?.[attr.name]}
                    currentValue={filters.specs[attr.name]}
                    onCommit={(minStr, maxStr) => setSpecRangeFilter(attr.name, minStr, maxStr)}
                  />
                )}
              </div>
            );
            // Gemini-B6_2026-12-20 END
          }

          return null;
        })}



    </div>
  );
}
