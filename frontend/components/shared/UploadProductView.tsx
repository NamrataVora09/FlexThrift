'use client';

// Gemini-B4_2026-12-20 START
// OLD CODE — retained for reference
// import { useEffect, useState, useRef } from 'react';
import { Suspense, useEffect, useState, useRef } from 'react';
// Gemini-B4_2026-12-20 END
import { useRouter, useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/layout/DashboardLayout';
import BulkCsvUpload from '@/components/shared/BulkCsvUpload';
import { api } from '@/lib/api';
import { useToast } from '@/lib/toast';
import { useAuth } from '@/lib/auth-context';
import { useSystem } from '@/lib/system-context';

// Gemini-B6_2026-12-20 START
// OLD CODE — retained for reference
// interface Attribute { name: string; type: string; required?: boolean; options?: string; }
interface Attribute { name: string; type: string; required?: boolean; options?: string; min_value?: number | null; max_value?: number | null; }

function validateNumericAttribute(attr: Attribute, rawVal: string): string | null {
  const trimmed = rawVal.trim();
  if (!trimmed) {
    return attr.required ? `${attr.name} is required` : null;
  }
  if (attr.type !== 'number') {
    return null;
  }
  const num = Number(trimmed);
  if (Number.isNaN(num) || !Number.isFinite(num)) {
    return `${attr.name} must be a valid number`;
  }
  const hasMin = attr.min_value !== null && attr.min_value !== undefined;
  const hasMax = attr.max_value !== null && attr.max_value !== undefined;
  if (hasMin && num < Number(attr.min_value)) {
    return hasMax
      ? `${attr.name} must be between ${attr.min_value} and ${attr.max_value}`
      : `${attr.name} must be at least ${attr.min_value}`;
  }
  if (hasMax && num > Number(attr.max_value)) {
    return hasMin
      ? `${attr.name} must be between ${attr.min_value} and ${attr.max_value}`
      : `${attr.name} must not exceed ${attr.max_value}`;
  }
  if (!hasMin && num <= 0) {
    return `${attr.name} must be greater than 0`;
  }
  return null;
}
// Gemini-B6_2026-12-20 END

interface PricingRule {
  id: number;
  filter_type: string;       // '', 'sub_category', 'category', 'listing_type'
  filter_value: number | string; // ID of the sub_category / category / listing_type
  filter_label: string;
  is_active: number;
  depreciation_range_min: number; // used_times lower bound
  depreciation_range_max: number; // used_times upper bound (0 = unlimited)
  depreciation_amount: number;    // additional % for depreciation
  // Sale specific
  deduction_threshold?: number;    // % — used for max allowed price
  // Rental specific
  deposit_deduction_threshold?: number;
  deposit_percentage?: number;
  max_cost_cap_per_day?: number;
}

interface FormMeta {
  listing_types: Array<{ id: number; type_name: string; usage_label?: string; field_config?: string; gender_config?: string }>;
  product_types: Array<{ id: number; name: string; listing_type_id: number }>;
  categories: Array<{ id: number; name: string; product_type_id?: number; product_type_ids?: string; applies_to?: string; field_config?: string }>;
  sub_categories: Array<{ id: number; name: string; category_id?: number; category_ids?: string; field_config?: string; applies_to?: string }>;
  colors: Array<{ id: number; name: string; hex_code: string }>;
  genders: Array<{ id: number; name: string }>;
  original_brands: Array<{ id: number; brand_name: string; brand_image?: string; listing_type_id?: number | string | null; listing_type_ids?: string | null }>;
  config: Record<string, string>;
  pricing_rules: PricingRule[];
  rental_pricing_rules: PricingRule[];
  validation_rules: ValidationRule[];
  attributes: {
    listing_type: Record<string, Attribute[]>;
    category: Record<string, Attribute[]>;
    sub_category: Record<string, Attribute[]>;
  };
  // Gemini-F2_2026-11-28 START
  locations?: {
    states: string[];
    state_cities: Record<string, string[]>;
  };
  // Gemini-F2_2026-11-28 END
}

interface ValidationRule {
  id: number;
  field_name: string;
  field_label: string;
  is_required: number;
  min_length: number | null;
  max_length: number | null;
  min_value: number | null;
  max_value: number | null;
  pattern: string | null;
  error_message: string | null;
  is_active: number;
}

interface Props { role: string; apiBasePath: string; redirectPath: string; }

const sectionStyle: React.CSSProperties = { background: '#fff', padding: 25, borderRadius: 12, marginBottom: 25, border: '1px solid #eee' };
const sectionTitle: React.CSSProperties = { fontWeight: 700, borderBottom: '2px solid #ffc63a', paddingBottom: 10, marginBottom: 20, display: 'inline-block', fontSize: '1.1rem' };
const labelStyle: React.CSSProperties = { fontWeight: 500, fontSize: '0.875rem', marginBottom: 4 };
const inputStyle: React.CSSProperties = { padding: 12, borderRadius: 8, border: '1px solid #ddd', fontSize: 14 };
const btnYellow: React.CSSProperties = { background: '#ffc63a', color: '#000', border: 'none', borderRadius: 10, padding: '14px 28px', fontWeight: 700 };
const priceSuggestion: React.CSSProperties = {
  background: '#ffc63a',
  color: '#000',
  padding: '24px 28px',
  borderRadius: 16,
  marginBottom: 20,
  boxShadow: '0 8px 30px rgba(255,198,58,0.15)',
  border: '1px solid rgba(0,0,0,0.05)'
};

// Gemini-F4_2026-11-28 START
// const PRODUCT_CSV_TEMPLATE = `title,seller_email,listing_type,original_price,selling_price,rental_cost,rental_deposit,description,brand_name,color,size,gender,category,times_used,condition_description,status,images
// Blue Denim Jacket,admin@example.com,sell,2500,1800,,,Stylish denim jacket,Levi's,Blue,L,Male,Jackets,3,Good condition,pending,"https://example.com/img1.jpg,https://example.com/img2.jpg"`;
const PRODUCT_CSV_TEMPLATE = `title,seller_email,listing_type,original_price,selling_price,rental_cost,rental_deposit,description,inclusions,exclusions,defects_declarations,brand_name,color,size,gender,category,times_used,condition_description,status,images
Blue Denim Jacket,admin@example.com,sell,2500,1800,,,Stylish denim jacket,Original tags,None,No,Levi's,Blue,L,Male,Jackets,3,Good condition,pending,"https://example.com/img1.jpg,https://example.com/img2.jpg"`;
// Gemini-F4_2026-11-28 END

// Gemini-F3_2026-11-28
const VALIDATION_SUMMARY_MSG = 'Please fix the highlighted errors before submitting.';

// Gemini-B4_2026-12-20 START
// OLD CODE — retained for reference
// export default function UploadProductView({ role, apiBasePath, redirectPath }: Props) {
export default function UploadProductView(props: Props) {
  return (
    <Suspense fallback={null}>
      <UploadProductViewInner {...props} />
    </Suspense>
  );
}

function UploadProductViewInner({ role, apiBasePath, redirectPath }: Props) {
// Gemini-B4_2026-12-20 END
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, triggerRefresh } = useAuth();
  const { settings } = useSystem();
  const { toastSuccess, toastError, toastWarning } = useToast();
  const imgRef = useRef<HTMLInputElement>(null);
  const billRef = useRef<HTMLInputElement>(null);
  const [meta, setMeta] = useState<FormMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});


  // Edit mode
  const [isEditMode, setIsEditMode] = useState(false);
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [existingBills, setExistingBills] = useState<string[]>([]);

  // Images
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [billFiles, setBillFiles] = useState<File[]>([]);
  const [billPreviews, setBillPreviews] = useState<string[]>([]);
  const [existingImages, setExistingImages] = useState<any[]>([]);
  const [deletedImageIds, setDeletedImageIds] = useState<number[]>([]);
  const [removedTempImagePaths, setRemovedTempImagePaths] = useState<string[]>([]);

  // Form state
  // Gemini-F4_2026-11-28 START
  // const [f, setF] = useState({
  //   listing_type: 'sell', title: '', gender: '', listing_type_category: '', product_type: '',
  //   category_id: '', sub_category_id: '', orignal_brand_id: '', description: '',
  //   color: '', used_times: '0', usage_label: 'Times Used', original_price: '', price: '', rental_deposit: '',
  //   rental_cost: '', allow_alter_fitting: false, dispatch_address: '', dispatch_state: '',
  //   dispatch_city: '', dispatch_pin_code: '', has_bill: false,
  //   admin_remarks: '', status: 'pending'
  // });
  const [f, setF] = useState({
    listing_type: 'sell', title: '', gender: '', listing_type_category: '', product_type: '',
    category_id: '', sub_category_id: '', orignal_brand_id: '', description: '',
    inclusions: '', exclusions: '', defects_declarations: '',
    color: '', used_times: '0', usage_label: 'Times Used', original_price: '', price: '', rental_deposit: '',
    rental_cost: '', allow_alter_fitting: false, dispatch_address: '', dispatch_state: '',
    dispatch_city: '', dispatch_pin_code: '', has_bill: false,
    admin_remarks: '', status: 'pending'
  });
  // Gemini-F4_2026-11-28 END
  const [attributeValues, setAttributeValues] = useState<Record<string, string>>({});
  const [dynamicAttributes, setDynamicAttributes] = useState<Attribute[]>([]);

  // Original Brand search
  const [obSearch, setObSearch] = useState('');
  const [obOpen, setObOpen] = useState(false);
  const [selectedOb, setSelectedOb] = useState<{ id: number; name: string } | null>(null);

  // Gemini-F2_2026-11-28 START
  const [stateIsOther, setStateIsOther] = useState(false);
  const [cityIsOther, setCityIsOther] = useState(false);
  // Gemini-F2_2026-11-28 END

  // Helper to resolve media URLs (handles both old filename-only and new prefixed paths)
  const resolveUrl = (path: string, type: 'product' | 'bill' = 'product') => {
    if (!path || path.startsWith('http')) return path;
    let cleanPath = path;
    if (!cleanPath.includes('uploads/')) {
      const prefix = type === 'product' ? 'uploads/products/' : 'uploads/bills/';
      cleanPath = prefix + cleanPath;
    }
    return `${process.env.NEXT_PUBLIC_BACKEND_URL}/${cleanPath}`;
  };

  // Cascading options
  const [productTypes, setProductTypes] = useState<Array<{ id: number; name: string }>>([]);
  const [categories, setCategories] = useState<Array<{ id: number; name: string }>>([]);
  const [subCategories, setSubCategories] = useState<Array<{ id: number; name: string }>>([]);

  useEffect(() => {
    api.get<FormMeta>(`${apiBasePath}/upload-form-data`).then((r) => {
      if (r.success && r.data) setMeta(r.data);
      setLoading(false);
    });
  }, [apiBasePath]);

  // Check for edit parameter and load product data
  useEffect(() => {
    const editId = searchParams.get('edit');
    if (editId && meta) {
      setIsEditMode(true);
      setEditingProductId(parseInt(editId));

      // Load product data for editing
      api.get(`${apiBasePath}/product/${editId}`).then((r) => {
        if (r.success && r.data) {
          const product = r.data as any;

          // Resolve IDs from Names (DB stores names, but dropdowns use IDs)
          const ltId = meta.listing_types.find(lt => lt.type_name === product.listing_type_category)?.id || '';
          const ptId = meta.product_types.find(pt => pt.name === product.product_type)?.id || '';
          const cId = meta.categories.find(c => c.name === product.category)?.id || '';
          const scId = meta.sub_categories.find(sc => sc.name === product.sub_category)?.id || '';

          // Gemini-F2_2026-11-28 START
          const rawDispatchState = (product.dispatch_state || '').trim();
          const rawDispatchCity = (product.dispatch_city || '').trim();
          const masterStates = meta.locations?.states || [];
          const matchedMasterState = masterStates.find(
            (s) => s.toLowerCase() === rawDispatchState.toLowerCase()
          );
          const editStateIsOther = Boolean(rawDispatchState) && !matchedMasterState;
          const resolvedEditState = matchedMasterState || rawDispatchState;

          const masterCitiesForState = !editStateIsOther && resolvedEditState
            ? (meta.locations?.state_cities?.[resolvedEditState] || [])
            : [];
          const matchedMasterCity = masterCitiesForState.find(
            (c) => c.toLowerCase() === rawDispatchCity.toLowerCase()
          );
          const editCityIsOther = Boolean(rawDispatchCity) && (!matchedMasterCity || editStateIsOther);
          const resolvedEditCity = matchedMasterCity || rawDispatchCity;
          setStateIsOther(editStateIsOther);
          setCityIsOther(editCityIsOther);
          // Gemini-F2_2026-11-28 END

          // Populate form with existing product data
          setF({
            listing_type: product.listing_type || 'sell',
            title: product.title || '',
            gender: product.gender || '',
            listing_type_category: String(ltId),
            product_type: String(ptId),
            category_id: String(cId),
            sub_category_id: String(scId),
            orignal_brand_id: product.orignal_brand_id || '',
            description: product.description || product.condition_description || '',
            // Gemini-F4_2026-11-28 START
            inclusions: product.inclusions || '',
            exclusions: product.exclusions || '',
            defects_declarations: product.defects_declarations || '',
            // Gemini-F4_2026-11-28 END
            color: product.color || '',
            used_times: String(product.used_times || product.times_used || '0'),
            usage_label: product.usage_label || 'Times Used',
            original_price: String(product.original_price || ''),
            price: String(product.price || ''),
            rental_deposit: String(product.rental_deposit || ''),
            rental_cost: String(product.rental_cost || ''),
            allow_alter_fitting: Boolean(Number(product.allow_alter_fitting)),
            dispatch_address: product.dispatch_address || '',
            // Gemini-F2_2026-11-28 START
            // dispatch_state: product.dispatch_state || '',
            // dispatch_city: product.dispatch_city || '',
            dispatch_state: resolvedEditState,
            dispatch_city: resolvedEditCity,
            // Gemini-F2_2026-11-28 END
            dispatch_pin_code: product.dispatch_pin_code || '',
            has_bill: Boolean(Number(product.has_bill)),
            admin_remarks: product.admin_remarks || '',
            status: product.status || 'pending',
          });

          // Load existing images
          if (product.images && Array.isArray(product.images)) {
            setExistingImages(product.images);
            setPreviews(product.images.map((img: any) => resolveUrl(img.image_path, 'product')));
          }

          // Handle existing bills
          if (product.bill_image) {
            try {
              const parsed = JSON.parse(product.bill_image);
              setExistingBills(Array.isArray(parsed) ? parsed.map((p: any) => resolveUrl(p, 'bill')) : [resolveUrl(product.bill_image, 'bill')]);
            } catch {
              setExistingBills([resolveUrl(product.bill_image, 'bill')]);
            }
          }

          // Set selected original brand if exists
          if (product.orignal_brand_id) {
            const brand = meta.original_brands.find(b => String(b.id) === String(product.orignal_brand_id));
            if (brand) {
              setSelectedOb({ id: brand.id, name: brand.brand_name });
            }
          }

          // Load existing specifications
          if (product.specifications) {
            try {
              const parsed = typeof product.specifications === 'string' ? JSON.parse(product.specifications) : product.specifications;
              if (parsed && typeof parsed === 'object') {
                setAttributeValues(parsed);
              }
            } catch (err) {
              console.error('Failed to parse specifications:', err);
            }
          }
        }
      }).catch((err) => {
        console.error('Failed to load product for editing:', err);
        setError('Failed to load product data for editing');
      });
    }
  }, [searchParams, meta, apiBasePath]);

  // Cascade: listing_type_category → product_types
  useEffect(() => {
    if (!meta || !f.listing_type_category) { setProductTypes([]); return; }
    setProductTypes(meta.product_types.filter(pt => String(pt.listing_type_id) === f.listing_type_category));
  }, [f.listing_type_category, meta]);

  // Cascade: product_type → categories
  useEffect(() => {
    if (!meta || !f.product_type) { setCategories([]); return; }
    setCategories(meta.categories.filter(c => {
      // Support both single product_type_id and JSON array product_type_ids
      // Check product_type_ids JSON array first (primary source)
      if (c.product_type_ids) {
        try {
          const ids = JSON.parse(c.product_type_ids || '[]');
          return ids.includes(Number(f.product_type)) || ids.includes(String(f.product_type));
        } catch { return false; }
      }
      // Fallback to single product_type_id
      if (c.product_type_id != null) {
        return String(c.product_type_id) === String(f.product_type);
      }
      return false;
    }));
  }, [f.product_type, meta]);

  // Cascade: category → sub_categories + filter genders by applies_to (category → sub-category fallback)
  const [filteredGenders, setFilteredGenders] = useState<Array<{ id: number; name: string }>>([]);
  useEffect(() => {
    if (!meta || !f.category_id) { setSubCategories([]); setFilteredGenders(meta?.genders || []); return; }
    setSubCategories(meta.sub_categories.filter(sc => {
      // Support both single category_id and JSON array category_ids
      // Check category_ids JSON array first (primary source)
      if (sc.category_ids) {
        try {
          const ids = JSON.parse(sc.category_ids || '[]');
          return ids.includes(Number(f.category_id)) || ids.includes(String(f.category_id));
        } catch { return false; }
      }
      // Fallback to single category_id
      if (sc.category_id != null) {
        return String(sc.category_id) === String(f.category_id);
      }
      return false;
    }));

    // Build a UNION of genders from both the selected category AND sub-category.
    // This ensures that if Lehenga Choli has [Female, Girls] and Mirror Work has [Red],
    // the user sees all three options — not just the sub-category's set.
    const genderNamesInFilter = new Set<string>();

    // Collect genders from the selected sub-category (if any)
    if (f.sub_category_id) {
      const selectedSubCat = meta.sub_categories.find(sc => String(sc.id) === String(f.sub_category_id));
      if (selectedSubCat && selectedSubCat.applies_to && selectedSubCat.applies_to !== 'all') {
        try {
          const appliesTo = JSON.parse(selectedSubCat.applies_to);
          if (Array.isArray(appliesTo) && appliesTo.length > 0 && !appliesTo.includes('N/A')) {
            appliesTo.forEach((a: string) => genderNamesInFilter.add(a.toLowerCase()));
          }
        } catch { }
      }
    }

    // Collect genders from the selected category (always, so category genders are never hidden)
    if (f.category_id) {
      const selectedCat = meta.categories.find(c => String(c.id) === String(f.category_id));
      if (selectedCat && selectedCat.applies_to && selectedCat.applies_to !== 'all') {
        try {
          const appliesTo = JSON.parse(selectedCat.applies_to);
          if (Array.isArray(appliesTo) && appliesTo.length > 0 && !appliesTo.includes('N/A')) {
            appliesTo.forEach((a: string) => genderNamesInFilter.add(a.toLowerCase()));
          }
        } catch { }
      }
    }

    // Build the filtered list from the union, preserving the original gender objects
    let filtered: Array<{ id: number; name: string }> =
      genderNamesInFilter.size > 0
        ? meta.genders.filter(g => genderNamesInFilter.has(g.name.toLowerCase()))
        : meta.genders; // If neither level has specific genders, show all

    // IMPORTANT: When editing, always include the product's current gender in the filtered list
    // This ensures the gender field shows the correct value even if it doesn't match current category/sub-category config
    if (f.gender && !filtered.some(g => g.name.toLowerCase() === f.gender.toLowerCase())) {
      const currentGender = meta.genders.find(g => g.name.toLowerCase() === f.gender.toLowerCase());
      if (currentGender) {
        filtered = [...filtered, currentGender];
      }
    }

    setFilteredGenders(filtered);

    // In new-upload mode: auto-clear gender if the current selection is no longer in the filtered list
    // In edit mode: keep the saved gender (it was already added above if missing from filtered)
    if (!isEditMode && f.gender && !filtered.some(g => g.name.toLowerCase() === f.gender.toLowerCase())) {
      setF(prev => ({ ...prev, gender: '' }));
    }
  }, [f.category_id, f.sub_category_id, meta, f.gender, isEditMode]);

  // Aggregate dynamic attributes from Listing Type, Category, and Sub-Category
  useEffect(() => {
    if (!meta) return;
    const attrs: Attribute[] = [];
    const seen = new Set<string>();

    // Add attributes from new attributes system
    if (meta.attributes) {
      // From listing type
      if (f.listing_type_category && meta.attributes.listing_type[f.listing_type_category]) {
        meta.attributes.listing_type[f.listing_type_category].forEach((attr: any) => {
          if (attr.name && !seen.has(attr.name.toLowerCase())) {
            attrs.push({
              name: attr.name,
              type: attr.type,
              required: attr.required === 1,
              options: attr.allowed_values ? attr.allowed_values.join(',') : '',
              // Gemini-B6_2026-12-20 START
              min_value: attr.min_value ?? null,
              max_value: attr.max_value ?? null,
              // Gemini-B6_2026-12-20 END
            });
            seen.add(attr.name.toLowerCase());
          }
        });
      }

      // From category
      if (f.category_id && meta.attributes.category[f.category_id]) {
        meta.attributes.category[f.category_id].forEach((attr: any) => {
          if (attr.name && !seen.has(attr.name.toLowerCase())) {
            attrs.push({
              name: attr.name,
              type: attr.type,
              required: attr.required === 1,
              options: attr.allowed_values ? attr.allowed_values.join(',') : '',
              // Gemini-B6_2026-12-20 START
              min_value: attr.min_value ?? null,
              max_value: attr.max_value ?? null,
              // Gemini-B6_2026-12-20 END
            });
            seen.add(attr.name.toLowerCase());
          }
        });
      }

      // From sub-category
      if (f.sub_category_id && meta.attributes.sub_category[f.sub_category_id]) {
        meta.attributes.sub_category[f.sub_category_id].forEach((attr: any) => {
          if (attr.name && !seen.has(attr.name.toLowerCase())) {
            attrs.push({
              name: attr.name,
              type: attr.type,
              required: attr.required === 1,
              options: attr.allowed_values ? attr.allowed_values.join(',') : '',
              // Gemini-B6_2026-12-20 START
              min_value: attr.min_value ?? null,
              max_value: attr.max_value ?? null,
              // Gemini-B6_2026-12-20 END
            });
            seen.add(attr.name.toLowerCase());
          }
        });
      }
    }

    // Fallback: Also check field_config for backward compatibility
    const addFromFieldConfig = (fc?: string) => {
      if (!fc) return;
      try {
        const config = JSON.parse(fc);
        const list = config.attributes || [];
        list.forEach((a: any) => {
          const attr = typeof a === 'string' ? { name: a, type: 'text' } : a;
          if (attr.name && !seen.has(attr.name.toLowerCase())) {
            attrs.push(attr);
            seen.add(attr.name.toLowerCase());
          }
        });
      } catch { }
    };

    if (f.listing_type_category) addFromFieldConfig(meta.listing_types.find(lt => String(lt.id) === f.listing_type_category)?.field_config);
    if (f.category_id) addFromFieldConfig(meta.categories.find(c => String(c.id) === f.category_id)?.field_config);
    if (f.sub_category_id) addFromFieldConfig(meta.sub_categories.find(sc => String(sc.id) === f.sub_category_id)?.field_config);

    setDynamicAttributes(attrs);
    // Initialize/clean attribute values
    setAttributeValues(prev => {
      const next: Record<string, string> = {};
      attrs.forEach(a => { if (prev[a.name] !== undefined) next[a.name] = prev[a.name]; else next[a.name] = ''; });
      return next;
    });
  }, [f.listing_type_category, f.category_id, f.sub_category_id, meta]);

  /**
   * Find the best matching pricing rule for the current product.
   * Priority: sub_category → category → listing_type → default (empty filter_type)
   * Within each level, match by used_times falling in [depreciation_range_min, depreciation_range_max]
   * (range_max === 0 means no upper bound)
   */
  const findPricingRule = (rules: PricingRule[], usedTimes: number): { rule: PricingRule; source: string } | null => {
    const match = (filterType: string, filterValue: number | string): PricingRule | null => {
      const pool = rules.filter(r =>
        r.filter_type === filterType && String(r.filter_value) === String(filterValue)
      );
      return pool.find(r =>
        usedTimes >= Number(r.depreciation_range_min) &&
        (Number(r.depreciation_range_max) === 0 || usedTimes <= Number(r.depreciation_range_max))
      ) ?? null;
    };

    if (f.sub_category_id) {
      const r = match('sub_category', f.sub_category_id);
      if (r) return { rule: r, source: 'Sub-Category' };
    }
    if (f.category_id) {
      const r = match('category', f.category_id);
      if (r) return { rule: r, source: 'Category' };
    }
    if (f.listing_type_category) {
      const r = match('listing_type', f.listing_type_category);
      if (r) return { rule: r, source: 'Listing Type' };
    }
    // Default: filter_type is empty string or 'default'
    const defaults = rules.filter(r => !r.filter_type || r.filter_type === 'default');
    const r = defaults.find(d =>
      usedTimes >= Number(d.depreciation_range_min) &&
      (Number(d.depreciation_range_max) === 0 || usedTimes <= Number(d.depreciation_range_max))
    ) ?? null;
    return r ? { rule: r, source: 'Default' } : null;
  };

  const getFieldConfigs = () => {
    const lt = meta?.listing_types?.find(l => String(l.id) === f.listing_type_category);
    // Use gender_config column if available, otherwise fall back to field_config JSON
    if (lt?.gender_config) {
      return { gender: lt.gender_config };
    }
    if (lt?.field_config) {
      try {
        const config = JSON.parse(lt.field_config);
        return {
          gender: config.gender || 'optional'
        };
      } catch {
        return { gender: 'optional' };
      }
    }
    return { gender: 'optional' };
  };
  const fieldConfigs = getFieldConfigs();

  const isInitialLoad = useRef(true);
  useEffect(() => {
    if (isEditMode && isInitialLoad.current && f.price) {
      isInitialLoad.current = false;
      return;
    }
    if (!meta || f.listing_type !== 'sell') return;
    const origPrice = parseFloat(f.original_price);
    if (!origPrice || origPrice <= 0) return;

    const usedTimes = parseInt(f.used_times || '0');
    const found = findPricingRule(meta.pricing_rules || [], usedTimes);

    let deductionThreshold = 0;
    let depreciationAmount = 0;
    if (found) {
      deductionThreshold = Number(found.rule.deduction_threshold);
      depreciationAmount = Number(found.rule.depreciation_amount);
    }

    // Suggested = original × (1 - (deductionThreshold + depreciationAmount) / 100)
    const suggested = (origPrice * (1 - (deductionThreshold + depreciationAmount) / 100));
    setF(prev => ({ ...prev, price: suggested > 0 ? suggested.toFixed(2) : '1.00' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.original_price, f.used_times, f.listing_type, f.sub_category_id, f.category_id, f.listing_type_category, meta, isEditMode]);

  // Auto-fill rental deposit & rental cost when original_price / used_times changes
  const isInitialRentalLoad = useRef(true);
  useEffect(() => {
    if (isEditMode && isInitialRentalLoad.current && f.rental_deposit) {
      isInitialRentalLoad.current = false;
      return;
    }
    if (!meta || f.listing_type !== 'rent') return;
    const origPrice = parseFloat(f.original_price);
    if (!origPrice || origPrice <= 0) return;

    const usedTimes = parseInt(f.used_times || '0');

    // Find rental pricing rule
    const found = findPricingRule(meta.rental_pricing_rules || [], usedTimes);
    let deposit = 0;
    let rental = 0;

    if (found) {
      const deductionThreshold = Number(found.rule.deposit_deduction_threshold ?? found.rule.deduction_threshold ?? 10);
      const depreciationAmount = Number(found.rule.depreciation_amount ?? 0);
      const globalMaxCap = parseFloat(meta.config.rental_max_cost_cap_per_day || '0');
      const maxCapPct = (found.rule.max_cost_cap_per_day !== undefined && found.rule.max_cost_cap_per_day !== null)
        ? Number(found.rule.max_cost_cap_per_day)
        : globalMaxCap;

      deposit = (origPrice * (1 - (deductionThreshold + depreciationAmount) / 100));
      rental = maxCapPct === 0 ? deposit : (deposit * (maxCapPct / 100));
    } else {
      // No rule found: Deposit = Original Price, Rental = same as Deposit (no percentage cap)
      deposit = origPrice;
      rental = deposit;
    }

    setF(prev => ({
      ...prev,
      rental_deposit: deposit > 0 ? deposit.toFixed(2) : '',
      rental_cost: rental > 0 ? rental.toFixed(2) : '',
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.original_price, f.used_times, f.listing_type, f.sub_category_id, f.category_id, f.listing_type_category, meta, isEditMode]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    let val = type === 'checkbox' ? (e.target as HTMLInputElement).checked : value;

    if (['original_price', 'price', 'rental_deposit', 'rental_cost'].includes(name) && typeof val === 'string') {
      const parts = val.split('.');
      if (parts[1] && parts[1].length > 2) {
        val = `${parts[0]}.${parts[1].slice(0, 2)}`;
      }
    }

    //Namrata 15th Sep-Bug178 Start
    if (name === 'has_bill' && val === false) {
      setExistingBills([]);
      setBillFiles([]);
      // billPreviews will auto-clear via existing useEffect
    }
    //Namrata 15th Sep-Bug178 End

    setF(prev => {
      const next = { ...prev, [name]: val };

      // Cascading Resets - Only trigger when user manually changes values
      if (name === 'listing_type_category') {
        next.product_type = '';
        next.category_id = '';
        next.sub_category_id = '';
        next.orignal_brand_id = '';
        setSelectedOb(null);
        setObSearch('');
      } else if (name === 'product_type') {
        next.category_id = '';
        next.sub_category_id = '';
      } else if (name === 'category_id') {
        next.sub_category_id = '';
        // Only reset gender when not in edit mode; in edit mode the saved gender is preserved
        // via the filteredGenders useEffect which always includes the product's current gender
        if (!isEditMode) {
          next.gender = '';
        }
      } else if (name === 'sub_category_id') {
        // Do NOT reset gender here — the filteredGenders useEffect already recomputes
        // the available gender options and keeps the current selection if still valid.
      }

      return next;
    });

    // Validate field on change
    const error = validateField(name, val);
    // Gemini-F3_2026-11-28 START
    // setFieldErrors(prev => {
    //   if (error) {
    //     return { ...prev, [name]: error };
    //   } else {
    //     const newErrors = { ...prev };
    //     delete newErrors[name];
    //     return newErrors;
    //   }
    // });
    setFieldErrors(prev => {
      if (error) {
        return { ...prev, [name]: error };
      } else {
        const newErrors = { ...prev };
        delete newErrors[name];
        if (Object.keys(newErrors).length === 0) {
          setError(cur => (cur === VALIDATION_SUMMARY_MSG ? '' : cur));
        }
        return newErrors;
      }
    });
    // Gemini-F3_2026-11-28 END
  };

  const handleImages = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    const max = parseInt(meta?.config?.max_product_images || '7');

    const currentTotal = existingImages.length + files.length;
    const remaining = max - currentTotal;

    if (remaining <= 0) {
      toastWarning('product_max_images', `Maximum ${max} images allowed.`, { max: String(max) });
      return;
    }

    const newToSelect = selected.slice(0, remaining);
    const newFiles = [...files, ...newToSelect];
    setFiles(newFiles);

    const existingPreviews = existingImages.map(img => resolveUrl(img.image_path, 'product'));
    const newPreviews = newFiles.map(f => URL.createObjectURL(f));
    setPreviews([...existingPreviews, ...newPreviews]);
  };

  const removeImage = (idx: number) => {
    if (idx < existingImages.length) {
      const removed = existingImages[idx];
      setExistingImages(prev => prev.filter((_, i) => i !== idx));
      if (removed.id) {
        setDeletedImageIds(prev => [...prev, removed.id]);
      } else if (removed.image_path) {
        setRemovedTempImagePaths(prev => [...prev, removed.image_path]);
      }
    } else {
      const fileIdx = idx - existingImages.length;
      const nextFiles = files.filter((_, i) => i !== fileIdx);
      setFiles(nextFiles);
    }
  };

  // Sync previews whenever files or existingImages change
  useEffect(() => {
    const ep = existingImages.map(img => resolveUrl(img.image_path, 'product'));
    const np = files.map(f => URL.createObjectURL(f));
    setPreviews([...ep, ...np]);
  }, [existingImages, files]);

  const handleBills = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    const max = 2; // Fixed limit for bills
    const currentTotal = existingBills.length + billFiles.length;
    const remaining = max - currentTotal;

    if (remaining <= 0) {
      toastWarning('product_max_bills', `Maximum ${max} bill uploads allowed.`, { max: String(max) });
      return;
    }

    const newToSelect = selected.slice(0, remaining);
    setBillFiles(prev => [...prev, ...newToSelect]);
  };

  const removeBill = (idx: number) => {
    if (idx < existingBills.length) {
      setExistingBills(prev => prev.filter((_, i) => i !== idx));
    } else {
      const fileIdx = idx - existingBills.length;
      setBillFiles(prev => prev.filter((_, i) => i !== fileIdx));
    }
  };

  // Sync bill previews
  useEffect(() => {
    const eb = existingBills.map(b => b.startsWith('http') ? b : `http://localhost:8080/${b}`);
    const nb = billFiles.map(f => {
      if (f.type.startsWith('image/')) return URL.createObjectURL(f);
      return ''; // For PDF/Word we might show an icon
    });
    setBillPreviews([...eb, ...nb]);
  }, [existingBills, billFiles]);

  const filterBrandByListingType = (b: { listing_type_ids?: string | null; listing_type_id?: number | string | null }, ltId: number): boolean => {
    let ids: number[] | null = null;
    if (b.listing_type_ids) {
      try {
        const parsed = typeof b.listing_type_ids === 'string' ? JSON.parse(b.listing_type_ids) : b.listing_type_ids;
        if (Array.isArray(parsed) && parsed.length > 0) ids = parsed.map(Number);
      } catch { }
    }
    if (ids !== null) return ids.includes(ltId);
    if (b.listing_type_id != null && b.listing_type_id !== '') return Number(b.listing_type_id) === ltId;
    return true; // If no listing type restriction, show for all
  };

  const filteredOriginalBrands = (meta?.original_brands || []).filter(b => {
    if (obSearch && !b.brand_name.toLowerCase().includes(obSearch.toLowerCase())) return false;
    // Only filter by listing type if a listing type is selected AND the brand has listing type restrictions
    if (f.listing_type_category && (b.listing_type_ids || b.listing_type_id)) {
      return filterBrandByListingType(b, Number(f.listing_type_category));
    }
    return true;
  });

  const selectOb = (b: { id: number; brand_name: string }) => {
    setSelectedOb({ id: b.id, name: b.brand_name });
    setF(prev => ({ ...prev, orignal_brand_id: String(b.id) }));
    setObOpen(false);
    setObSearch('');
  };

  const clearOb = () => { setSelectedOb(null); setF(prev => ({ ...prev, orignal_brand_id: '' })); };

  // Client-side validation using configured rules
  const validateField = (fieldName: string, value: any): string | null => {
    // Gemini-F2_2026-11-28 START
    if (fieldName === 'dispatch_state' || fieldName === 'dispatch_city') {
      const label = fieldName === 'dispatch_state' ? 'State' : 'City';
      const trimmed = typeof value === 'string' ? value.trim() : '';
      if (!trimmed) return `${label} is required`;
      if (trimmed.length < 2) return `${label} must be at least 2 characters`;
      if (trimmed.length > 100) return `${label} must not exceed 100 characters`;
      if (['other', 'others'].includes(trimmed.toLowerCase())) {
        return `Please enter a valid ${label} name`;
      }
    }
    // Gemini-F2_2026-11-28 END
    // Gemini-F4_2026-11-28 START
    if (fieldName === 'defects_declarations') {
      const trimmed = typeof value === 'string' ? value.trim() : '';
      if (!trimmed) return 'Any Defects / Declarations is required';
    }
    // Gemini-F4_2026-11-28 END

    if (!meta?.validation_rules) return null;
    const rule = meta.validation_rules.find(r => r.field_name === fieldName);
    if (!rule || !rule.is_active) return null;

    // Required check
    if (rule.is_required && (!value || value === '')) {
      return rule.error_message || `${rule.field_label} is required`;
    }

    // Skip other validations if empty
    if (!value || value === '') return null;

    // Length checks for strings
    if (typeof value === 'string') {
      if (rule.min_length && value.length < rule.min_length) {
        return rule.error_message || `${rule.field_label} must be at least ${rule.min_length} characters`;
      }
      if (rule.max_length && value.length > rule.max_length) {
        return rule.error_message || `${rule.field_label} must not exceed ${rule.max_length} characters`;
      }
      if (rule.pattern) {
        const regex = new RegExp(rule.pattern);
        if (!regex.test(value)) {
          return rule.error_message || `${rule.field_label} format is invalid`;
        }
      }
    }

    // Value checks for numbers
    if (typeof value === 'number' || !isNaN(parseFloat(value))) {
      const numValue = parseFloat(value);
      if (rule.min_value !== null && numValue < rule.min_value) {
        return rule.error_message || `${rule.field_label} must be at least ${rule.min_value}`;
      }
      if (rule.max_value !== null && numValue > rule.max_value) {
        return rule.error_message || `${rule.field_label} must not exceed ${rule.max_value}`;
      }
    }

    return null;
  };

  // Gemini-F3_2026-11-28 START
  // const validateForm = (): boolean => {
  //   const errors: Record<string, string> = {};
  //   let isValid = true;
  //
  //   // Validate each field based on validation_rules
  //   if (meta?.validation_rules) {
  //     meta.validation_rules.forEach(rule => {
  //       if (!rule.is_active) return;
  //       const fieldName = rule.field_name;
  //       const value = f[fieldName as keyof typeof f];
  //       const error = validateField(fieldName, value);
  //       if (error) {
  //         errors[fieldName] = error;
  //         isValid = false;
  //       }
  //     });
  //   }
  //
  //   // Gemini-F2_2026-11-28 START
  //   (['dispatch_state', 'dispatch_city'] as const).forEach((locField) => {
  //     if (!errors[locField]) {
  //       const locErr = validateField(locField, f[locField]);
  //       if (locErr) {
  //         errors[locField] = locErr;
  //         isValid = false;
  //       }
  //     }
  //   });
  //   // Gemini-F2_2026-11-28 END
  //
  //   // Validate required dynamic attributes (text, number, picklist)
  //   dynamicAttributes.forEach(attr => {
  //     if (attr.required) {
  //       const val = (attributeValues[attr.name] || '').trim();
  //       if (!val) {
  //         errors[`attr_${attr.name}`] = `${attr.name} is required`;
  //         isValid = false;
  //       } else if (attr.type === 'number' && isNaN(Number(val))) {
  //         errors[`attr_${attr.name}`] = `${attr.name} must be a valid number`;
  //         isValid = false;
  //       }
  //     }
  //   });
  //
  //   // Validate product images (only for new products, not edit mode)
  //   if (!isEditMode) {
  //     const hasImages = files.length > 0;
  //     if (!hasImages) {
  //       errors['product_images'] = 'At least one product image is required';
  //       isValid = false;
  //     }
  //   }
  //
  //   setFieldErrors(errors);
  //   return isValid;
  // };
  //
  // const handleSubmit = async (e: React.FormEvent) => {
  //   e.preventDefault();
  //   setFieldErrors({}); // Clear previous field errors
  //
  //   // Run client-side validation
  //   if (!validateForm()) {
  //     // Scroll to first error
  //     const firstErrorField = Object.keys(fieldErrors)[0];
  //     if (firstErrorField) {
  //       const fieldElement = document.querySelector(`[name="${firstErrorField}"]`) as HTMLElement;
  //       if (fieldElement) {
  //         fieldElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
  //         fieldElement.focus();
  //       }
  //     }
  //     return;
  //   }
  const validateForm = (): { isValid: boolean; errors: Record<string, string> } => {
    const errors: Record<string, string> = {};
    let isValid = true;

    // Validate each field based on validation_rules
    if (meta?.validation_rules) {
      meta.validation_rules.forEach(rule => {
        if (!rule.is_active) return;
        const fieldName = rule.field_name;
        const value = f[fieldName as keyof typeof f];
        const error = validateField(fieldName, value);
        if (error) {
          errors[fieldName] = error;
          isValid = false;
        }
      });
    }

    // Gemini-F2_2026-11-28 START
    (['dispatch_state', 'dispatch_city'] as const).forEach((locField) => {
      if (!errors[locField]) {
        const locErr = validateField(locField, f[locField]);
        if (locErr) {
          errors[locField] = locErr;
          isValid = false;
        }
      }
    });
    // Gemini-F2_2026-11-28 END

    // Gemini-F4_2026-11-28 START
    if (!errors['defects_declarations']) {
      const defErr = validateField('defects_declarations', f.defects_declarations);
      if (defErr) {
        errors['defects_declarations'] = defErr;
        isValid = false;
      }
    }
    // Gemini-F4_2026-11-28 END

    // Gemini-B6_2026-12-20 START
    // OLD CODE — retained for reference
    // // Validate required dynamic attributes (text, number, picklist)
    // dynamicAttributes.forEach(attr => {
    //   if (attr.required) {
    //     const val = (attributeValues[attr.name] || '').trim();
    //     if (!val) {
    //       errors[`attr_${attr.name}`] = `${attr.name} is required`;
    //       isValid = false;
    //     } else if (attr.type === 'number' && isNaN(Number(val))) {
    //       errors[`attr_${attr.name}`] = `${attr.name} must be a valid number`;
    //       isValid = false;
    //     }
    //   }
    // });
    // Validate ALL dynamic attributes (required checks + logical numeric bounds even when optional)
    dynamicAttributes.forEach(attr => {
      const val = (attributeValues[attr.name] || '').trim();
      const attrErr = validateNumericAttribute(attr, val);
      if (attrErr) {
        errors[`attr_${attr.name}`] = attrErr;
        isValid = false;
      }
    });
    // Gemini-B6_2026-12-20 END

    // Validate product images (only for new products, not edit mode)
    if (!isEditMode) {
      const hasImages = files.length > 0;
      if (!hasImages) {
        errors['product_images'] = 'At least one product image is required';
        isValid = false;
      }
    }

    setFieldErrors(errors);
    return { isValid, errors };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFieldErrors({}); // Clear previous field errors

    // Run client-side validation
    const validation = validateForm();
    if (!validation.isValid) {
      setError(VALIDATION_SUMMARY_MSG);
      // Scroll to first error
      const firstErrorField = Object.keys(validation.errors)[0];
      if (firstErrorField) {
        const fieldElement = document.querySelector(`[name="${firstErrorField}"]`) as HTMLElement;
        if (fieldElement) {
          fieldElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
          fieldElement.focus();
        }
      }
      return;
    }
  // Gemini-F3_2026-11-28 END

    const configs = getFieldConfigs();
    // Only validate gender if it's mandatory (not hidden or optional)
    if (configs.gender === 'mandatory' && !f.gender) { setError('Gender is required'); setSubmitting(false); return; }

    // Validate original price doesn't exceed configured max
    if (f.original_price && meta) {
      const maxOrig = parseFloat(meta.config?.max_original_price || '1000000000');
      if (parseFloat(f.original_price) > maxOrig) {
        setError(`Original price cannot exceed ₹${maxOrig.toLocaleString('en-IN')} (platform limit).`);
        setSubmitting(false);
        return;
      }
    }

    // Validate sale price doesn't exceed max allowed (based on pricing rule)
    if (f.listing_type === 'sell' && f.original_price && f.price && meta) {
      const origPrice = parseFloat(f.original_price);
      const usedTimes = parseInt(f.used_times || '0');
      const found = findPricingRule(meta.pricing_rules || [], usedTimes);
      const deductionThreshold = found ? Number(found.rule.deduction_threshold) : 0;
      // Maximum Allowed Price = original × (1 - deductionThreshold / 100)
      const maxPrice = (origPrice * (1 - deductionThreshold / 100));
      if (parseFloat(f.price) > maxPrice) {
        const src = found ? found.source : 'Default';
        setError(`Sale price cannot exceed ₹${maxPrice.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (Original ₹${origPrice.toLocaleString('en-IN', { minimumFractionDigits: 2 })}${deductionThreshold > 0 ? ` minus ${deductionThreshold}% deduction threshold — ${src} rule` : ''})`);
        setSubmitting(false);
        return;
      }
    }

    // Validate rental cost doesn't exceed max allowed (based on pricing rule)
    if (f.listing_type === 'rent' && f.rental_cost && meta) {
      const origPrice = parseFloat(f.original_price || '0');
      const usedTimes = parseInt(f.used_times || '0');
      const found = findPricingRule(meta.rental_pricing_rules || [], usedTimes);

      // dynamic values from settings
      let deductionThreshold = parseFloat(meta.config.rental_base_deposit_deduction || '0');

      if (found) {
        deductionThreshold = Number(found.rule.deposit_deduction_threshold ?? found.rule.deduction_threshold ?? deductionThreshold);
      }

      // 1. Validate Deposit Amount based on base deduction threshold
      const enteredDeposit = parseFloat(f.rental_deposit || '0');
      const maxDepositAllowed = (origPrice * (1 - deductionThreshold / 100));
      if (enteredDeposit > maxDepositAllowed) {
        setError(`Deposit cannot exceed ₹${maxDepositAllowed.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (based on ${deductionThreshold}% base deduction rule)`);
        setSubmitting(false);
        return;
      }

      // 2. Validate Rental Cost based on ENTERED deposit
      // When a rule exists and max_cost_cap_per_day === 0, it means rental cost = deposit (no percentage cap)
      // Only fall back to global setting if NO rule was found at all
      let maxCapPct: number;
      if (found && found.rule.max_cost_cap_per_day !== undefined && found.rule.max_cost_cap_per_day !== null) {
        maxCapPct = Number(found.rule.max_cost_cap_per_day);
      } else if (!found) {
        // No rule found — use global fallback (0 = no cap, rental = deposit)
        maxCapPct = parseFloat(meta.config.rental_max_cost_cap_per_day || '0');
      } else {
        maxCapPct = 0;
      }
      const maxRentalAllowed = maxCapPct === 0 ? enteredDeposit : (enteredDeposit * maxCapPct / 100);

      if (parseFloat(f.rental_cost) > maxRentalAllowed + 0.01) {
        const src = found ? found.source : 'Global Default';
        const capDesc = maxCapPct === 0 ? 'equals deposit (0% cap)' : `${maxCapPct}% cap based on ${src}`;
        setError(`Rental cost cannot exceed ₹${maxRentalAllowed.toLocaleString('en-IN', { minimumFractionDigits: 2 })} per day (${capDesc})`);
        setSubmitting(false);
        return;
      }
    }
    try {
      setError(''); setSuccess(''); setSubmitting(true);
      const fd = new FormData();
      // Map frontend field names to backend expected names
      const fieldMap: Record<string, string> = { used_times: 'times_used', description: 'condition_description' };
      Object.entries(f).forEach(([k, v]) => {
        const key = fieldMap[k] || k;
        // Skip gender field if it's hidden
        if (k === 'gender' && fieldConfigs.gender === 'hidden') return;
        if (typeof v === 'boolean') { if (v) fd.append(key, '1'); } else fd.append(key, v);
      });

      fd.set('has_bill', f.has_bill ? '1' : '0');//Namrata 15th Sep-Bug178

      files.forEach(file => fd.append('product_images[]', file));
      billFiles.forEach(file => fd.append('bill_images[]', file));

      // Validate image count and size before upload
      const maxImages = Number(cfg.max_product_images || 2);
      const maxImageSizeMB = Number(cfg.max_image_size_mb || 2);
      const maxImageSizeBytes = maxImageSizeMB * 1024 * 1024;
      
      if (files.length > maxImages) {
        setError(`Maximum ${maxImages} images allowed per product. You selected ${files.length} images.`);
        return;
      }
      
      for (const file of files) {
        if (file.size > maxImageSizeBytes) {
          const fileSizeMB = (file.size / (1024 * 1024)).toFixed(2);
          setError(`Image size exceeds maximum limit of ${maxImageSizeMB}MB. Your image is ${fileSizeMB}MB.`);
          return;
        }
      }

      // Validate bill requirement
      if (f.has_bill && existingBills.length + billFiles.length === 0) {
        setError("Please upload at least one bill image or uncheck 'I have a bill'.");
        setSubmitting(false);
        return;
      }

      // Include dynamic attributes
      fd.append('specifications', JSON.stringify(attributeValues));

      let res;
      if (isEditMode && editingProductId) {
        // Prepare data
        const fieldMap: Record<string, string> = { used_times: 'times_used', description: 'condition_description' };

        // Add deleted images if any
        if (deletedImageIds.length > 0) {
          fd.append('deleted_images_ids', JSON.stringify(deletedImageIds));
        }

        // Add removed temp images if any
        if (removedTempImagePaths.length > 0) {
          fd.append('removed_temp_images', JSON.stringify(removedTempImagePaths));
        }

        // Add retained bill images (send relative paths, or empty array if all removed)
        const relativeBills = existingBills.map(url => {
          if (url.includes('/uploads/')) {
            return 'uploads/' + url.split('/uploads/')[1];
          }
          return url;
        });
        fd.append('retained_bill_images', JSON.stringify(relativeBills));

        // Direct update for all roles.
        // Backend handles status and snapshotting for admins, sellers, and both users.
        res = await api.upload(`${apiBasePath}/update-product/${editingProductId}`, fd);
      } else {
        // Create new product
        res = await api.upload(`${apiBasePath}/upload-product`, fd);
      }

      if (res.success) {
        const role = user?.role || '';
        const isSuperAdmin = ['super_admin', 'superadmin'].includes(role);
        const isAdmin = role === 'admin';
        const reviewRequired = meta?.config.product_approval_required === '1' || meta?.config.product_approval_required === 'true';

        // Auto-approved only for super_admin.
        // Admin edits always go to pending for super_admin review.
        // Regular sellers: auto-approved only if review is not required.
        let isAutoApproved = false;
        if (isSuperAdmin) {
          isAutoApproved = true;
        } else if (isAdmin) {
          isAutoApproved = false; // admin edits always go to pending
        } else {
          isAutoApproved = !reviewRequired;
        }

        const successMessage = isEditMode
          ? (isAutoApproved ? 'Product updated successfully!' : 'Product edit submitted and pending approval!')
          : (isAutoApproved ? 'Product uploaded!' : 'Product uploaded and pending approval!');

        toastSuccess('product_upload_success', res.message || successMessage);
        setSuccess(res.message || successMessage);
        setFieldErrors({});

        // Trigger refresh to update subscription quota on dashboard
        if (!isEditMode && role === 'seller') {
          triggerRefresh();
        }

        setTimeout(() => router.push(redirectPath), 1500);
      }
      else {
        setError(res.message || (isEditMode ? 'Update failed' : 'Upload failed'));
        // Parse field errors from backend response
        if (res.errors && typeof res.errors === 'object') {
          // Map backend field names back to frontend field names
          const reverseFieldMap: Record<string, string> = { times_used: 'used_times', condition_description: 'description' };
          const mappedErrors: Record<string, string> = {};
          Object.entries(res.errors).forEach(([backendField, errorMsg]) => {
            const frontendField = reverseFieldMap[backendField] || backendField;
            mappedErrors[frontendField] = errorMsg as string;
          });
          setFieldErrors(mappedErrors);
          // Scroll to first field with error
          const firstErrorField = Object.keys(mappedErrors)[0];
          if (firstErrorField) {
            const fieldElement = document.querySelector(`[name="${firstErrorField}"]`) as HTMLElement;
            if (fieldElement) {
              fieldElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
              fieldElement.focus();
            }
          }
        }
      }
    } catch (err) {
      console.error('Upload Error:', err);
      setError('An unexpected error occurred during upload. Please check your connection.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !meta) return (
    <DashboardLayout requiredRoles={[role]}>
      <div className="text-center py-5"><div className="spinner-border" style={{ color: '#ffc63a' }}></div></div>
    </DashboardLayout>
  );

  const cfg = meta.config;
  const isSell = f.listing_type === 'sell';
  const origPrice = parseFloat(f.original_price || '0');

  // ── Sale Price Suggestion Calculator (uses pricing_rules table) ──
  const salePriceSuggestion = (() => {
    const origPrice = parseFloat(f.original_price);
    if (!origPrice || origPrice <= 0) return null;

    const usedTimes = parseInt(f.used_times || '0');
    const found = findPricingRule(meta.pricing_rules || [], usedTimes);

    const deductionThreshold = found ? Number(found.rule.deduction_threshold) : 0;
    const depreciationAmount = found ? Number(found.rule.depreciation_amount) : 0;
    const source = found ? found.source : 'Default';

    // Suggested = original × (1 - (deductionThreshold + depreciationAmount) / 100)
    const suggestedPrice = (origPrice * (1 - (deductionThreshold + depreciationAmount) / 100));
    // Maximum Allowed = original × (1 - deductionThreshold / 100)
    const maxAllowedPrice = (origPrice * (1 - deductionThreshold / 100));

    return { deductionThreshold, depreciationAmount, suggestedPrice, maxAllowedPrice, source, ruleLabel: found?.rule.filter_label || '' };
  })();

  // ── Rental Price Suggestion Calculator (uses rental_pricing_rules table) ──
  const rentalPriceSuggestion = (() => {
    if (isSell) return null;
    const origPrice = parseFloat(f.original_price);
    if (!origPrice || origPrice <= 0) return null;

    const usedTimes = parseInt(f.used_times || '0');

    // Find rental pricing rule
    const found = findPricingRule(meta.rental_pricing_rules || [], usedTimes);

    // dynamic values from settings
    let deductionThreshold = parseFloat(cfg.rental_base_deposit_deduction || '0');
    let depreciationAmount = 0;

    let suggestedRental = 0;
    let source = found ? found.source : '';

    if (found) {
      deductionThreshold = Number(found.rule.deposit_deduction_threshold ?? found.rule.deduction_threshold ?? deductionThreshold);
      depreciationAmount = Number(found.rule.depreciation_amount ?? 0);

      const suggestedDeposit = (origPrice * (1 - (deductionThreshold + depreciationAmount) / 100));
      const maxDeposit = (origPrice * (1 - deductionThreshold / 100));

      const globalMaxCap = parseFloat(cfg.rental_max_cost_cap_per_day || '0');
      const maxCapPct = (found.rule.max_cost_cap_per_day !== undefined && found.rule.max_cost_cap_per_day !== null)
        ? Number(found.rule.max_cost_cap_per_day)
        : globalMaxCap;
      const suggestedRental = maxCapPct === 0 ? suggestedDeposit : (suggestedDeposit * (maxCapPct / 100));
      const maxRental = maxCapPct === 0 ? maxDeposit : (maxDeposit * (maxCapPct / 100));

      return {
        deductionThreshold,
        depreciationAmount,
        depositPct: 100,
        suggestedDeposit,
        maxDeposit,
        suggestedRental,
        maxRental,
        maxCapPct,
        source,
        ruleLabel: found.rule.filter_label || ''
      };
    } else {
      // No specific rule matches — Deposit = Original Price, Rental = same as Deposit
      const suggestedDeposit = origPrice;
      const maxDeposit = origPrice;
      const suggestedRental = suggestedDeposit;
      const maxRental = maxDeposit;

      return {
        deductionThreshold: 0,
        depreciationAmount: 0,
        depositPct: 100,
        suggestedDeposit,
        maxDeposit,
        suggestedRental,
        maxRental,
        maxCapPct: 0,
        source: 'No Rule',
        ruleLabel: 'No Pricing Rule'
      };
    }
  })();

  if (user && Number(user.blocked_seller) === 1) {
    return (
      <DashboardLayout requiredRoles={[role]}>
        <div className="container-fluid p-4 p-md-5 d-flex align-items-center justify-content-center" style={{ minHeight: '70vh' }}>
          <div className="text-center p-5 shadow-sm" style={{ maxWidth: 500, background: '#fff', borderRadius: 24, border: '1px solid #fee2e2' }}>
            <div className="mb-4" style={{ width: 80, height: 80, background: '#fee2e2', borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
              <i className="bi bi-shield-lock-fill" style={{ fontSize: '2.5rem', color: '#ef4444' }}></i>
            </div>
            <h3 style={{ fontWeight: 800, color: '#1a1a1a', marginBottom: 15 }}>Seller Access Restricted</h3>
            <p className="text-muted mb-4" style={{ lineHeight: 1.6 }}>
              Your seller privileges have been restricted by the administrator. You are currently unable to upload new products or manage existing listings.
            </p>
            <div className="p-3 mb-4" style={{ background: '#f9fafb', borderRadius: 12, border: '1px solid #eee', fontSize: '0.9rem' }}>
              <i className="bi bi-info-circle me-2" style={{ color: '#6b7280' }}></i>
              Please contact platform support for more information or to request a review of your account status.
            </div>
            <button
              onClick={() => router.push(redirectPath.includes('superadmin') ? '/superadmin' : '/seller')}
              className="btn btn-dark px-4 py-2"
              style={{ borderRadius: 10, fontWeight: 600 }}
            >
              Return to Dashboard
            </button>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  // Gemini-F3_2026-11-28 START
  const errorAlert = (error || Object.keys(fieldErrors).length > 0) ? (
    <div className="alert alert-danger mb-3 shadow-sm border-0" style={{ borderRadius: 12, background: '#fee2e2', color: '#991b1b', padding: '15px 20px' }}>
      <div className="d-flex align-items-center mb-1">
        <i className="bi bi-exclamation-circle-fill me-2" style={{ fontSize: '1.1rem' }}></i>
        <span className="fw-bold">{error || VALIDATION_SUMMARY_MSG}</span>
      </div>
      {Object.keys(fieldErrors).length > 0 && (
        <ul className="mb-0 mt-2 ps-3 small" style={{ listStyleType: 'disc' }}>
          {Object.entries(fieldErrors).map(([field, msg]) => (
            <li key={field} className="fw-medium">{msg}</li>
          ))}
        </ul>
      )}
    </div>
  ) : null;
  // Gemini-F3_2026-11-28 END

  return (
    <DashboardLayout requiredRoles={[role]}>
      <div className="container-fluid px-2 py-4 px-md-3 py-md-5">
        <div style={{ maxWidth: 1400, margin: '0 auto' }}>
          {/*Namrata 20th Sep-BugUI.10 Start*/}
          {/*<div className="d-flex justify-content-between align-items-center mb-4">
            <div>*/}
            <div className="d-flex justify-content-center justify-content-md-between align-items-center mb-4">
              <div className="text-center text-md-start">
          {/*Namrata 20th Sep-BugUI.10 End*/}
              <h2 style={{ fontWeight: 800, margin: 0, color: '#1a1a1a' }}>
                <i className={isEditMode ? "bi bi-pencil-square" : "bi bi-cloud-upload"} style={{ color: '#ffc63a', marginRight: 15 }}></i>
                {isEditMode ? 'Edit Product' : 'Upload New Product'}
              </h2>
              <p className="text-muted mb-0">
                {isEditMode ? 'Update your product details' : `List your item on ${settings.site_name}`}
              </p>
            </div>
          </div>





          {/* Gemini-F3_2026-11-28 START */}
          {/* {error && (
            <div className="alert alert-danger mb-4 shadow-sm border-0" style={{ borderRadius: 12, background: '#fee2e2', color: '#991b1b', padding: '15px 20px' }}>
              <div className="d-flex align-items-center mb-1">
                <i className="bi bi-exclamation-circle-fill me-2" style={{ fontSize: '1.1rem' }}></i>
                <span className="fw-bold">{error}</span>
              </div>
              {Object.keys(fieldErrors).length > 0 && (
                <ul className="mb-0 mt-2 ps-3 small" style={{ listStyleType: 'disc' }}>
                  {Object.entries(fieldErrors).map(([field, msg]) => (
                    <li key={field} className="fw-medium">{msg}</li>
                  ))}
                </ul>
              )}
            </div>
          )} */}
          {errorAlert}
          {/* Gemini-F3_2026-11-28 END */}
          {success && <div className="alert alert-success border-0 shadow-sm" style={{ borderRadius: 12 }}><i className="bi bi-check-circle-fill me-2"></i>{success}</div>}

          {isEditMode && f.status === 'rejected' && f.admin_remarks && (
            <div className="alert border-0 shadow-sm mb-4" style={{ borderRadius: 12, background: 'rgba(237,76,120,0.1)', borderLeft: '5px solid #ed4c78' }}>
              <h6 className="fw-bold text-danger mb-1 mt-1">
                <i className="bi bi-x-circle-fill me-2"></i>Product Rejected
              </h6>
              <p className="mb-1 text-dark" style={{ fontSize: '0.9rem' }}>
                <strong>Reason:</strong> {f.admin_remarks}
              </p>
              <small className="text-muted">Please correct the issues mentioned above and save your changes for re-approval.</small>
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ background: '#fff', borderRadius: 15, boxShadow: '0 4px 15px rgba(0,0,0,0.08)', border: 'none', overflow: 'hidden', padding: 30 }}>

            {/* ── Basic Details ── */}
            <div style={sectionStyle}>
              <h5 style={sectionTitle}><i className="bi bi-info-circle me-2"></i>Basic Details</h5>

              <div className="mb-4">
                {/*Namrata 20th Sep-BugUI.11 Start*/}
                {/*<div className="btn-group w-100" role="group">*/}
                <div className="btn-group w-100 d-none d-md-flex" role="group">
                {/*Namrata 20th Sep-BugUI.11 End*/}
                  <input type="radio" className="btn-check" name="listing_type_radio" id="sell" value="sell" checked={isSell} onChange={() => setF(p => ({ ...p, listing_type: 'sell' }))} />
                  <label className="btn" htmlFor="sell" style={{ border: '1px solid #ddd', color: isSell ? '#fff' : '#666', background: isSell ? '#d96459' : '#fff', borderColor: isSell ? '#d96459' : '#ddd', fontWeight: 600 }}>
                    <i className="bi bi-currency-rupee me-1"></i> Sell
                  </label>
                  <input type="radio" className="btn-check" name="listing_type_radio" id="rent" value="rent" checked={!isSell} onChange={() => setF(p => ({ ...p, listing_type: 'rent' }))} />
                  <label className="btn " htmlFor="rent" style={{ border: '1px solid #ddd', color: !isSell ? '#fff' : '#666', background: !isSell ? '#008080' : '#fff', borderColor: !isSell ? '#008080' : '#ddd', fontWeight: 600 }}>
                    <i className="bi bi-clock-history me-1"></i> Rent
                  </label>
                </div>
              </div>
              {/*Namrata 20th Sep-BugUI.11 Start*/}
              {/* MOBILE VIEW: Stacked separated buttons (Hidden on desktop) */}
                <div className="d-flex d-md-none flex-column w-100 gap-2 mb-4" role="group">
                  <input type="radio" className="btn-check" name="listing_type_radio_mobile" id="sell_mobile" value="sell" checked={isSell} onChange={() => setF(p => ({ ...p, listing_type: 'sell' }))} />
                  <label className="btn w-100" htmlFor="sell_mobile" style={{ border: '1px solid #ddd', color: isSell ? '#fff' : '#666', background: isSell ? '#d96459' : '#fff', borderColor: isSell ? '#d96459' : '#ddd', fontWeight: 600 }}>
                    <i className="bi bi-currency-rupee me-1"></i> Sell
                  </label>
                  
                  <input type="radio" className="btn-check" name="listing_type_radio_mobile" id="rent_mobile" value="rent" checked={!isSell} onChange={() => setF(p => ({ ...p, listing_type: 'rent' }))} />
                  <label className="btn w-100" htmlFor="rent_mobile" style={{ border: '1px solid #ddd', color: !isSell ? '#fff' : '#666', background: !isSell ? '#008080' : '#fff', borderColor: !isSell ? '#008080' : '#ddd', fontWeight: 600 }}>
                    <i className="bi bi-clock-history me-1"></i> Rent
                  </label>
                </div>
              {/*Namrata 20th Sep-BugUI.11 End*/}

              <div className="row g-3">
                <div className="col-md-6"><label className="form-label" style={labelStyle}>Product Title <span className="text-danger">*</span></label><input className="form-control" style={inputStyle} name="title" value={f.title} onChange={handleChange} />
                  {fieldErrors.title && <small className="text-danger" style={{ fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>{fieldErrors.title}</small>}
                </div>
                <div className="col-md-6"><label className="form-label" style={labelStyle}>Listing Type <span className="text-danger">*</span></label>
                  <select className="form-select" style={inputStyle} name="listing_type_category" value={f.listing_type_category} onChange={handleChange}>
                    <option value="">Select Type</option>
                    {meta.listing_types.map(lt => <option key={lt.id} value={lt.id}>{lt.type_name}</option>)}
                  </select>
                  {fieldErrors.listing_type_category && <small className="text-danger" style={{ fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>{fieldErrors.listing_type_category}</small>}
                </div>
                <div className="col-md-3"><label className="form-label" style={labelStyle}>Product Type <span className="text-danger">*</span></label>
                  <select className="form-select" style={inputStyle} name="product_type" value={f.product_type} onChange={handleChange} disabled={!productTypes.length}>
                    <option value="">{productTypes.length ? 'Select' : 'Select Listing Type first'}</option>
                    {productTypes.map(pt => <option key={pt.id} value={pt.id}>{pt.name}</option>)}
                  </select>
                  {fieldErrors.product_type && <small className="text-danger" style={{ fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>{fieldErrors.product_type}</small>}
                </div>
                <div className="col-md-3"><label className="form-label" style={labelStyle}>Category <span className="text-danger">*</span></label>
                  <select className="form-select" style={inputStyle} name="category_id" value={f.category_id} onChange={handleChange} disabled={!categories.length}>
                    <option value="">{categories.length ? 'Select' : 'Select Product Type first'}</option>
                    {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  {fieldErrors.category_id && <small className="text-danger" style={{ fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>{fieldErrors.category_id}</small>}
                </div>

                <div className="col-md-3"><label className="form-label" style={labelStyle}>Sub-Category <small>(Optional)</small></label>
                  <select className="form-select" style={inputStyle} name="sub_category_id" value={f.sub_category_id} onChange={handleChange} disabled={!subCategories.length}>
                    <option value="">{subCategories.length ? 'Select (Optional)' : (f.category_id ? 'No sub-categories available' : 'Select Category first')}</option>
                    {subCategories.map(sc => <option key={sc.id} value={sc.id}>{sc.name}</option>)}
                  </select>
                  {fieldErrors.sub_category_id && <small className="text-danger" style={{ fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>{fieldErrors.sub_category_id}</small>}
                </div>
                {fieldConfigs.gender !== 'hidden' && (
                  <div className="col-md-3">
                    <label className="form-label" style={labelStyle}>
                      Gender {fieldConfigs.gender === 'mandatory' && <span className="text-danger">*</span>}
                    </label>
                    <select className="form-select" style={inputStyle} name="gender" value={f.gender} onChange={handleChange} disabled={!f.category_id}>
                      <option value="">{f.category_id ? 'Select Gender' : 'Select Category first'}</option>
                      {filteredGenders.map(g => <option key={g.id} value={g.name}>{g.name}</option>)}
                    </select>
                    {fieldErrors.gender && <small className="text-danger" style={{ fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>{fieldErrors.gender}</small>}
                  </div>
                )}
                <div className="col-md-3">
                  <label className="form-label" style={labelStyle}>Original Brand</label>
                  <div style={{ position: 'relative' }} onClick={(e) => e.stopPropagation()}>
                    <div className="input-group">
                      <span className="input-group-text bg-white border-end-0"><i className="bi bi-search"></i></span>
                      <input className="form-control border-start-0 border-end-0" style={inputStyle} placeholder="Search brands..." value={obSearch} onChange={(e) => { setObSearch(e.target.value); setObOpen(true); }} onFocus={() => setObOpen(true)} />
                      <span className="input-group-text bg-white border-start-0 text-muted"><i className="bi bi-chevron-down small"></i></span>
                    </div>
                    {obOpen && (
                      <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: '#fff', border: '1px solid #ced4da', borderTop: 'none', borderRadius: '0 0 8px 8px', zIndex: 1050, maxHeight: 220, overflowY: 'auto', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '4px 8px', borderBottom: '1px solid #f1f3f5' }}>
                          <button type="button" onClick={() => setObOpen(false)} style={{ background: 'none', border: 'none', color: '#6c757d', padding: '2px 6px', cursor: 'pointer', fontSize: '0.9rem' }}>
                            <i className="bi bi-x-lg"></i>
                          </button>
                        </div>
                        {filteredOriginalBrands.map(b => (
                          <div key={b.id} onClick={() => selectOb(b)} style={{ padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', borderBottom: '1px solid #f1f3f5', transition: 'background 0.15s' }}
                            onMouseEnter={e => e.currentTarget.style.background = '#f8f9fa'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                            <span style={{ fontSize: '0.85rem', fontWeight: 500, color: '#333' }}>{b.brand_name}</span>
                          </div>
                        ))}
                        {filteredOriginalBrands.length === 0 && <div className="text-center text-muted py-3 small">No brands found</div>}
                      </div>
                    )}
                    {selectedOb && (
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '4px 10px', background: '#f1f3f5', border: '1px solid #dee2e6', borderRadius: 6, marginTop: 6, fontSize: '0.85rem', color: '#495057' }}>
                        <span>{selectedOb.name}</span>
                        <button type="button" onClick={clearOb} style={{ background: 'none', border: 'none', color: '#adb5bd', padding: 0, lineHeight: 1, fontSize: '1.1rem', cursor: 'pointer' }}><i className="bi bi-x"></i></button>
                      </div>
                    )}
                  </div>
                  {fieldErrors.orignal_brand_id && <small className="text-danger" style={{ fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>{fieldErrors.orignal_brand_id}</small>}
                </div>

                <div className="col-md-12"><label className="form-label" style={labelStyle}>Description <span className="text-danger">*</span></label><textarea className="form-control" style={inputStyle} name="description" rows={4} value={f.description} onChange={handleChange} />
                  {fieldErrors.description && <small className="text-danger" style={{ fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>{fieldErrors.description}</small>}
                </div>
                {/* Gemini-F4_2026-11-28 START */}
                <div className="col-md-6">
                  <label className="form-label" style={labelStyle}>Inclusions <small className="text-muted">(Optional)</small></label>
                  <textarea
                    className="form-control"
                    style={inputStyle}
                    name="inclusions"
                    rows={3}
                    placeholder="e.g., Original box, dust bag, detachable strap, tags"
                    value={f.inclusions}
                    onChange={handleChange}
                  />
                  {fieldErrors.inclusions && <small className="text-danger" style={{ fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>{fieldErrors.inclusions}</small>}
                </div>
                <div className="col-md-6">
                  <label className="form-label" style={labelStyle}>Exclusions <small className="text-muted">(Optional)</small></label>
                  <textarea
                    className="form-control"
                    style={inputStyle}
                    name="exclusions"
                    rows={3}
                    placeholder="e.g., Original box missing, belt/charger not included"
                    value={f.exclusions}
                    onChange={handleChange}
                  />
                  {fieldErrors.exclusions && <small className="text-danger" style={{ fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>{fieldErrors.exclusions}</small>}
                </div>
                <div className="col-md-12">
                  <label className="form-label" style={labelStyle}>Any Defects / Declarations <span className="text-danger">*</span></label>
                  <textarea
                    className={`form-control${fieldErrors.defects_declarations ? ' is-invalid' : ''}`}
                    style={inputStyle}
                    name="defects_declarations"
                    rows={3}
                    placeholder="Yes - describe any defects/declarations, or write No"
                    value={f.defects_declarations}
                    onChange={handleChange}
                  />
                  <small className="text-muted d-block mt-1">Yes - describe any defects/declarations, or write No</small>
                  {fieldErrors.defects_declarations && <small className="text-danger" style={{ fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>{fieldErrors.defects_declarations}</small>}
                </div>
                {/* Gemini-F4_2026-11-28 END */}
              </div>
            </div>


            {/* ── Specifications ── */}
            <div style={sectionStyle}>
              <h5 style={sectionTitle}><i className="bi bi-rulers me-2"></i>Specifications</h5>
              <div className="row g-3">
                <div className="col-md-3"><label className="form-label" style={labelStyle}>Color <span className="text-danger">*</span></label>
                  <select className="form-select" style={inputStyle} name="color" value={f.color} onChange={handleChange}>
                    <option value="">Select Color</option>
                    {meta.colors.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                  </select>
                  {fieldErrors.color && <small className="text-danger" style={{ fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>{fieldErrors.color}</small>}
                </div>
                <div className="col-md-3"><label className="form-label" style={labelStyle}>Number of times used <span className="text-danger">*</span></label>
                  <input type="number" className="form-control" style={inputStyle} name="used_times" min="0" value={f.used_times} onChange={handleChange} />
                  <small className="text-muted">Enter 0 if brand new</small>
                  {fieldErrors.used_times && <small className="text-danger" style={{ fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>{fieldErrors.used_times}</small>}
                </div>
                <div className="col-md-3"><label className="form-label" style={labelStyle}>Usage Label <span className="text-danger">*</span></label>
                  <select className="form-select" style={inputStyle} name="usage_label" value={f.usage_label} onChange={handleChange}>
                    <option value="Times Used">Times Used (e.g., 5 Times Used)</option>
                    <option value="Months Used">Months Used (e.g., 5 Months Used)</option>
                    <option value="Years Used">Years Used (e.g., 5 Years Used)</option>
                  </select>
                  <small className="text-muted">How the usage/age will be displayed</small>
                  {fieldErrors.usage_label && <small className="text-danger" style={{ fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>{fieldErrors.usage_label}</small>}
                </div>
                <div className="col-md-3"><label className="form-label" style={labelStyle}>Original Price <span className="text-danger">*</span></label>
                  <div className="input-group"><span className="input-group-text">₹</span><input type="number" className="form-control" style={inputStyle} name="original_price" step="1" min="1" value={f.original_price} onChange={handleChange} /></div>
                  {(() => {
                    const maxOrig = parseFloat(meta?.config?.max_original_price || '1000000000');
                    const entered = parseFloat(f.original_price || '0');
                    return entered > maxOrig
                      ? <small className="text-danger fw-bold">Exceeds max: ₹{maxOrig.toLocaleString('en-IN')}</small>
                      : <small className="text-muted">Max: ₹{maxOrig.toLocaleString('en-IN')}</small>;
                  })()
                  }
                  {fieldErrors.original_price && <small className="text-danger" style={{ fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>{fieldErrors.original_price}</small>}
                </div>

                {/* Dynamic taxonomy attributes */}
                {dynamicAttributes.map((attr, i) => {
                  const attrKey = `attr_${attr.name}`;
                  const attrError = fieldErrors[attrKey];
                  return (
                    <div key={i} className="col-md-3">
                      <label className="form-label" style={labelStyle}>
                        {attr.name} {attr.required && <span className="text-danger">*</span>}
                      </label>
                      {attr.type === 'picklist' ? (
                        <select
                          className={`form-select${attrError ? ' is-invalid' : ''}`}
                          style={inputStyle}
                          value={attributeValues[attr.name] || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setAttributeValues(prev => ({ ...prev, [attr.name]: val }));
                            if (attr.required && !val) {
                              setFieldErrors(prev => ({ ...prev, [attrKey]: `${attr.name} is required` }));
                            } else {
                              setFieldErrors(prev => { const n = { ...prev }; delete n[attrKey]; return n; });
                            }
                          }}
                        >
                          <option value="">Select {attr.name}</option>
                          {(attr.options || '').split(',').map((o: string) => o.trim()).filter(Boolean).map((opt: string, idx: number) => (
                            <option key={idx} value={opt}>{opt}</option>
                          ))}
                        </select>
                      ) : (
                        <>
                          {/* Gemini-B6_2026-12-20 START */}
                          {/* OLD CODE — retained for reference
                          <input
                            type={attr.type === 'number' ? 'number' : 'text'}
                            className={`form-control${attrError ? ' is-invalid' : ''}`}
                            style={inputStyle}
                            placeholder={attr.name}
                            value={attributeValues[attr.name] || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setAttributeValues(prev => ({ ...prev, [attr.name]: val }));
                              if (attr.required && !val.trim()) {
                                setFieldErrors(prev => ({ ...prev, [attrKey]: `${attr.name} is required` }));
                              } else if (attr.type === 'number' && val.trim() && isNaN(Number(val))) {
                                setFieldErrors(prev => ({ ...prev, [attrKey]: `${attr.name} must be a valid number` }));
                              } else {
                                setFieldErrors(prev => { const n = { ...prev }; delete n[attrKey]; return n; });
                              }
                            }}
                          />
                          */}
                          <input
                            type={attr.type === 'number' ? 'number' : 'text'}
                            min={attr.type === 'number' ? (attr.min_value ?? 0.01) : undefined}
                            max={attr.type === 'number' && attr.max_value != null ? attr.max_value : undefined}
                            step={attr.type === 'number' ? 'any' : undefined}
                            className={`form-control${attrError ? ' is-invalid' : ''}`}
                            style={inputStyle}
                            placeholder={attr.type === 'number' && (attr.min_value != null || attr.max_value != null)
                              ? `${attr.name} (${attr.min_value ?? 0}–${attr.max_value ?? '∞'})`
                              : attr.name}
                            value={attributeValues[attr.name] || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setAttributeValues(prev => ({ ...prev, [attr.name]: val }));
                              const err = validateNumericAttribute(attr, val);
                              if (err) {
                                setFieldErrors(prev => ({ ...prev, [attrKey]: err }));
                              } else {
                                setFieldErrors(prev => { const n = { ...prev }; delete n[attrKey]; return n; });
                              }
                            }}
                          />
                          {attr.type === 'number' && (attr.min_value != null || attr.max_value != null) && !attrError && (
                            <small className="text-muted d-block mt-1" style={{ fontSize: '0.75rem' }}>
                              Range: {attr.min_value ?? 0} – {attr.max_value ?? '∞'}
                            </small>
                          )}
                          {/* Gemini-B6_2026-12-20 END */}
                        </>
                      )}
                      {attrError && <small className="text-danger" style={{ fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>{attrError}</small>}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* ── Sale Pricing ── */}
            {isSell && (
              <div style={sectionStyle}>
                <h5 style={sectionTitle}><i className="bi bi-currency-rupee me-2"></i>Sale Pricing</h5>
                <div className="row g-3">
                  <div className="col-md-12">
                    {salePriceSuggestion && (
                      <div style={priceSuggestion}>
                        <div className="d-flex justify-content-between align-items-center">
                          <div>
                            <small>Suggested Sale Price</small>
                            <h4 className="mb-0">₹{salePriceSuggestion.suggestedPrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</h4>
                            {salePriceSuggestion.ruleLabel && (
                              <div className="mt-2 small" style={{ opacity: 0.9 }}>
                                <i className="bi bi-info-circle me-1"></i>
                                {salePriceSuggestion.ruleLabel} ({salePriceSuggestion.source} Rule)
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="col-md-6">
                    <label className="form-label" style={labelStyle}>Sale Price <span className="text-danger">*</span></label>
                    <div className="input-group"><span className="input-group-text">₹</span><input type="number" className="form-control" style={inputStyle} name="price" step="0.01" value={f.price} onChange={handleChange} /></div>
                    <small className={parseFloat(f.price) > (salePriceSuggestion?.maxAllowedPrice || 0) ? "text-danger fw-bold" : "text-muted"}>
                      Must be at least {salePriceSuggestion ? salePriceSuggestion.deductionThreshold : (cfg.sale_base_discount || '0')}% less than original price
                      {salePriceSuggestion && ` (Max: ₹${salePriceSuggestion.maxAllowedPrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`}
                    </small>
                    {fieldErrors.price && <small className="text-danger" style={{ fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>{fieldErrors.price}</small>}
                  </div>
                </div>
              </div>
            )}

            {/* ── Rental Pricing ── */}
            {!isSell && (
              <div style={sectionStyle}>
                <h5 style={sectionTitle}><i className="bi bi-clock-history me-2"></i>Rental Pricing</h5>
                <div className="row g-3">
                  <div className="col-md-12">
                    {rentalPriceSuggestion && (
                      <div style={priceSuggestion}>
                        <div className="row">
                          <div className="col-md-6 mb-3 mb-md-0">
                            <div className="text-dark opacity-75 small fw-semibold mb-1">Suggested (Deposit + Rent/Day)</div>
                            <div className="h4 mb-0 fw-bold">₹{rentalPriceSuggestion.suggestedDeposit.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} + ₹{rentalPriceSuggestion.suggestedRental.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                          </div>
                          <div className="col-md-6">
                            <div className="text-dark opacity-75 small fw-semibold mb-1">Maximum (Deposit + Rent/Day)</div>
                            <div className="h4 mb-0 fw-bold">₹{rentalPriceSuggestion.maxDeposit.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} + ₹{rentalPriceSuggestion.maxRental.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                          </div>
                          <div className="col-12 mt-3 pt-3 border-top border-dark border-opacity-10 d-flex align-items-center gap-2 small">
                            <i className="bi bi-info-circle"></i>
                            <span className="fw-medium">
                              {rentalPriceSuggestion.source === 'System Fallback'
                                ? 'Global Default (System Fallback Rule)'
                                : `${rentalPriceSuggestion.ruleLabel || 'Specific Match'} (${rentalPriceSuggestion.source} Rule)`}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="col-md-4">
                    <label className="form-label" style={labelStyle}>Deposit Amount</label>
                    <div className="input-group"><span className="input-group-text">₹</span><input type="number" className="form-control" style={inputStyle} name="rental_deposit" step="0.01" value={f.rental_deposit} onChange={handleChange} /></div>
                    <small className={(parseFloat(f.rental_deposit) > (origPrice - (origPrice * (rentalPriceSuggestion?.deductionThreshold ?? 0) / 100))) ? "text-danger fw-bold" : "text-muted"}>
                      {rentalPriceSuggestion?.deductionThreshold ? `At least ${rentalPriceSuggestion.deductionThreshold}% less than original` : 'Maximum allowed is original price'}
                      {origPrice > 0 && ` (Max: ₹${(origPrice - (origPrice * (rentalPriceSuggestion?.deductionThreshold ?? 0) / 100)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`}
                    </small>
                    {fieldErrors.rental_deposit && <small className="text-danger" style={{ fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>{fieldErrors.rental_deposit}</small>}
                  </div>
                  <div className="col-md-4">
                    <label className="form-label" style={labelStyle}>Rental Cost (per day)</label>
                    <div className="input-group"><span className="input-group-text">₹</span><input type="number" className="form-control" style={inputStyle} name="rental_cost" step="0.01" value={f.rental_cost} onChange={handleChange} /></div>
                    <small className={(() => {
                      const dep = parseFloat(f.rental_deposit || '0');
                      const cap = rentalPriceSuggestion?.maxCapPct;
                      const maxAllowed = (cap === 0 || cap === null || cap === undefined) ? dep : (dep * (cap ?? 0) / 100);
                      return parseFloat(f.rental_cost || '0') > maxAllowed + 0.01 ? 'text-danger fw-bold' : 'text-muted';
                    })()}>
                      {(() => {
                        const cap = rentalPriceSuggestion?.maxCapPct;
                        if (cap === 0) return 'Max: Deposit Amount (0% cap = full deposit)';
                        if (cap == null) return 'Recommended daily rate';
                        return `Max ${cap}% of deposit per day`;
                      })()}
                    </small>
                    {fieldErrors.rental_cost && <small className="text-danger" style={{ fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>{fieldErrors.rental_cost}</small>}
                  </div>
                  <div className="col-md-12">
                    <div className="form-check"><input className="form-check-input" type="checkbox" name="allow_alter_fitting" checked={f.allow_alter_fitting as boolean} onChange={handleChange} /><label className="form-check-label">Allow buyer to alter the fitting</label></div>
                  </div>
                </div>
              </div>
            )}

            {/* ── Dispatch Address ── */}
            <div style={sectionStyle}>
              <h5 style={sectionTitle}><i className="bi bi-geo-alt me-2"></i>Dispatch Address</h5>
              <div className="row g-3">
                <div className="col-md-12"><label className="form-label" style={labelStyle}>Dispatch From <span className="text-danger">*</span></label><textarea className="form-control" style={inputStyle} name="dispatch_address" rows={2} value={f.dispatch_address} onChange={handleChange} autoComplete="off" /><small className="text-muted">Full address from where the product will be dispatched</small>
                  {fieldErrors.dispatch_address && <small className="text-danger" style={{ fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>{fieldErrors.dispatch_address}</small>}
                </div>
                {/* Gemini-F2_2026-11-28 START */}
                {/*
                <div className="col-md-4"><label className="form-label" style={labelStyle}>State <span className="text-danger">*</span></label><input className="form-control" style={inputStyle} name="dispatch_state" placeholder="e.g., Delhi" value={f.dispatch_state} onChange={handleChange} autoComplete="off" />
                  {fieldErrors.dispatch_state && <small className="text-danger" style={{ fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>{fieldErrors.dispatch_state}</small>}
                </div>
                <div className="col-md-4"><label className="form-label" style={labelStyle}>City <span className="text-danger">*</span></label><input className="form-control" style={inputStyle} name="dispatch_city" placeholder="e.g., New Delhi" value={f.dispatch_city} onChange={handleChange} autoComplete="off" />
                  {fieldErrors.dispatch_city && <small className="text-danger" style={{ fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>{fieldErrors.dispatch_city}</small>}
                </div>
                */}
                <div className="col-md-4">
                  <SearchableLocationField
                    label="State"
                    fieldName="dispatch_state"
                    options={meta?.locations?.states || []}
                    value={f.dispatch_state}
                    isOther={stateIsOther}
                    placeholder="Search state..."
                    customPlaceholder="Enter state name"
                    error={fieldErrors.dispatch_state}
                    onSelectMaster={(val) => {
                      const prevState = f.dispatch_state;
                      setStateIsOther(false);
                      const changed = prevState.trim().toLowerCase() !== val.trim().toLowerCase();
                      if (changed) {
                        setCityIsOther(false);
                      }
                      setF(prev => ({
                        ...prev,
                        dispatch_state: val,
                        dispatch_city: changed ? '' : prev.dispatch_city,
                      }));
                      setFieldErrors(prev => {
                        const next = { ...prev };
                        delete next.dispatch_state;
                        if (changed) delete next.dispatch_city;
                        return next;
                      });
                    }}
                    onSelectOther={() => {
                      setStateIsOther(true);
                      setCityIsOther(true);
                      setF(prev => ({
                        ...prev,
                        dispatch_state: '',
                        dispatch_city: '',
                      }));
                      setFieldErrors(prev => {
                        const next = { ...prev };
                        delete next.dispatch_state;
                        delete next.dispatch_city;
                        return next;
                      });
                    }}
                    onClear={() => {
                      setStateIsOther(false);
                      setCityIsOther(false);
                      setF(prev => ({ ...prev, dispatch_state: '', dispatch_city: '' }));
                      setFieldErrors(prev => {
                        const next = { ...prev };
                        const err = validateField('dispatch_state', '');
                        if (err) next.dispatch_state = err;
                        delete next.dispatch_city;
                        return next;
                      });
                    }}
                    onCustomChange={(val) => {
                      setF(prev => ({ ...prev, dispatch_state: val }));
                      const err = validateField('dispatch_state', val);
                      setFieldErrors(prev => {
                        const next = { ...prev };
                        if (err) next.dispatch_state = err;
                        else delete next.dispatch_state;
                        return next;
                      });
                    }}
                  />
                </div>
                <div className="col-md-4">
                  <SearchableLocationField
                    label="City"
                    fieldName="dispatch_city"
                    options={
                      !stateIsOther && f.dispatch_state
                        ? (meta?.locations?.state_cities?.[f.dispatch_state] || [])
                        : []
                    }
                    value={f.dispatch_city}
                    isOther={cityIsOther}
                    disabled={!f.dispatch_state && !stateIsOther}
                    placeholder={!f.dispatch_state && !stateIsOther ? 'Select State first' : 'Search city...'}
                    customPlaceholder="Enter city name"
                    error={fieldErrors.dispatch_city}
                    onSelectMaster={(val) => {
                      setCityIsOther(false);
                      setF(prev => ({ ...prev, dispatch_city: val }));
                      setFieldErrors(prev => {
                        const next = { ...prev };
                        delete next.dispatch_city;
                        return next;
                      });
                    }}
                    onSelectOther={() => {
                      setCityIsOther(true);
                      setF(prev => ({ ...prev, dispatch_city: '' }));
                      setFieldErrors(prev => {
                        const next = { ...prev };
                        delete next.dispatch_city;
                        return next;
                      });
                    }}
                    onClear={() => {
                      setCityIsOther(false);
                      setF(prev => ({ ...prev, dispatch_city: '' }));
                      setFieldErrors(prev => {
                        const next = { ...prev };
                        const err = validateField('dispatch_city', '');
                        if (err) next.dispatch_city = err;
                        return next;
                      });
                    }}
                    onCustomChange={(val) => {
                      setF(prev => ({ ...prev, dispatch_city: val }));
                      const err = validateField('dispatch_city', val);
                      setFieldErrors(prev => {
                        const next = { ...prev };
                        if (err) next.dispatch_city = err;
                        else delete next.dispatch_city;
                        return next;
                      });
                    }}
                  />
                </div>
                {/* Gemini-F2_2026-11-28 END */}
                <div className="col-md-4"><label className="form-label" style={labelStyle}>PIN Code <span className="text-danger">*</span></label><input className="form-control" style={inputStyle} name="dispatch_pin_code" pattern="[0-9]{6}" maxLength={6} placeholder="e.g., 110034" value={f.dispatch_pin_code} onChange={handleChange} autoComplete="off" /><small className="text-muted">6-digit pin code</small>
                  {fieldErrors.dispatch_pin_code && <small className="text-danger" style={{ fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>{fieldErrors.dispatch_pin_code}</small>}
                </div>
              </div>
            </div>

            {cfg.image_upload_guidelines && (
              <div className="alert alert-info small mb-3 shadow-sm border-0" style={{ borderRadius: 12, background: '#e0f2fe', color: '#0369a1' }}>
                <i className="bi bi-info-circle-fill me-2" style={{ fontSize: '1.1rem' }}></i>
                <strong>Image Guidelines:</strong>
                <div className="mt-2 ms-4" style={{ whiteSpace: 'pre-line' }}>{cfg.image_upload_guidelines}</div>
              </div>
            )}

            {/* ── Product Images ── */}
            <div style={sectionStyle}>
              <h5 style={sectionTitle}><i className="bi bi-images me-2"></i>Product Images <span className="text-danger">*</span></h5>
              <input ref={imgRef} type="file" accept="image/*" multiple onChange={handleImages} style={{ display: 'none' }} />
              <button type="button" className="btn" style={{ border: '2px dashed #ffc63a', background: 'rgba(255,198,58,0.05)', borderRadius: 12, padding: '20px', width: '100%', textAlign: 'center', opacity: submitting ? 0.6 : 1, cursor: submitting ? 'not-allowed' : 'pointer' }} onClick={() => !submitting && imgRef.current?.click()} disabled={submitting}>
                <i className="bi bi-cloud-arrow-up" style={{ fontSize: '2rem', color: '#ffc63a' }}></i>
                <p className="mb-0 mt-1 fw-bold small">Click to upload images</p>
                <p className="text-muted mb-0" style={{ fontSize: '0.75rem' }}>Up to {cfg.max_product_images || '2'} images (Max {cfg.max_image_size_mb || '2'}MB each)</p>
              </button>
              {fieldErrors.product_images && <small className="text-danger" style={{ fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>{fieldErrors.product_images}</small>}
              {previews.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 15, marginTop: 20 }}>
                  {previews.map((src, i) => (
                    <div key={i} style={{ position: 'relative', aspectRatio: '1', borderRadius: 10, overflow: 'hidden', border: '1px solid #eee', background: '#f8f9fa' }}>
                      <img src={src} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      <button type="button" onClick={() => removeImage(i)} style={{ position: 'absolute', top: 5, right: 5, background: 'rgba(0,0,0,0.7)', color: '#fff', border: 'none', borderRadius: '50%', width: 24, height: 24, fontSize: 14, lineHeight: 1, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>×</button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* ── Bill Upload ── */}
            <div style={sectionStyle}>
              <h5 style={sectionTitle}><i className="bi bi-receipt me-2"></i>Bill (Optional)</h5>
              <div className="form-check mb-3" >
                <input className="form-check-input" type="checkbox" name="has_bill" checked={f.has_bill as boolean} onChange={handleChange} />
                <label className="form-check-label">I have the original bill/invoice</label>
              </div>
              {f.has_bill && (
                <>
                  <input ref={billRef} type="file" accept="image/*,application/pdf,.doc,.docx" multiple onChange={handleBills} style={{ display: 'none' }} />
                  <button type="button" className="btn" style={{ border: '2px dashed #ffc63a', background: 'rgba(255,198,58,0.05)', borderRadius: 12, padding: '20px', width: '100%', textAlign: 'center', opacity: submitting ? 0.6 : 1, cursor: submitting ? 'not-allowed' : 'pointer' }} onClick={() => !submitting && billRef.current?.click()} disabled={submitting}>
                    <i className="bi bi-paperclip" style={{ fontSize: '2rem', color: '#ffc63a' }}></i>
                    <p className="mb-0 mt-1 fw-bold small">Click to upload bill</p>
                    <p className="text-muted mb-0" style={{ fontSize: '0.75rem' }}>Up to 2 files (Images, PDF, Word)</p>
                  </button>

                  {billPreviews.length > 0 && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 15, marginTop: 20 }}>
                      {billPreviews.map((src, i) => (
                        <div key={i} style={{ position: 'relative', aspectRatio: '1', borderRadius: 10, overflow: 'hidden', border: '1px solid #eee', background: '#f8f9fa' }}>
                          {src ? (
                            <img src={src} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            <div className="w-100 h-100 d-flex flex-column align-items-center justify-content-center text-muted">
                              <i className="bi bi-file-earmark-text" style={{ fontSize: '1.5rem' }}></i>
                              <span style={{ fontSize: '0.65rem' }}>DOC/PDF</span>
                            </div>
                          )}
                          <button type="button" onClick={() => removeBill(i)} style={{ position: 'absolute', top: 5, right: 5, background: 'rgba(0,0,0,0.7)', color: '#fff', border: 'none', borderRadius: '50%', width: 24, height: 24, fontSize: 14, lineHeight: 1, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>×</button>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Gemini-F3_2026-11-28 START */}
            {errorAlert}
            {/* Gemini-F3_2026-11-28 END */}
            {/* ── Submit ── */}
            <div className="d-grid gap-2">
              <button type="submit" className="btn btn-lg sa-filter-btn" style={{ ...btnYellow, opacity: (submitting || success) ? 0.7 : 1, cursor: (submitting || success) ? 'not-allowed' : 'pointer' }} disabled={submitting || !!success}>
                {submitting ? (
                  <><span className="spinner-border spinner-border-sm me-2"></span>{isEditMode ? 'Updating...' : 'Uploading...'}</>
                ) : success ? (
                  <><i className="bi bi-check-circle me-2"></i>{isEditMode ? 'Updated!' : 'Uploaded!'}</>
                ) : (
                  <><i className="bi bi-cloud-upload me-2"></i>{isEditMode ? 'Save' : 'Upload Product'}</>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </DashboardLayout>
  );
}

// Gemini-F2_2026-11-28 START
interface SearchableLocationFieldProps {
  label: string;
  fieldName: string;
  options: string[];
  value: string;
  isOther: boolean;
  disabled?: boolean;
  placeholder: string;
  customPlaceholder: string;
  error?: string;
  onSelectMaster: (value: string) => void;
  onSelectOther: () => void;
  onClear: () => void;
  onCustomChange: (value: string) => void;
}

function SearchableLocationField({
  label,
  fieldName,
  options,
  value,
  isOther,
  disabled = false,
  placeholder,
  customPlaceholder,
  error,
  onSelectMaster,
  onSelectOther,
  onClear,
  onCustomChange,
}: SearchableLocationFieldProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const customInputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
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

  const displayValue = open
    ? query
    : (isOther ? 'Others' : value);

  return (
    <div ref={containerRef} style={{ position: 'relative' }}>
      <label className="form-label" style={labelStyle}>
        {label} <span className="text-danger">*</span>
      </label>
      <div className="input-group">
        <span className="input-group-text bg-white border-end-0">
          <i className="bi bi-search text-muted"></i>
        </span>
        <input
          type="text"
          className={`form-control border-start-0 border-end-0${error && !isOther ? ' is-invalid' : ''}`}
          style={inputStyle}
          name={!isOther ? fieldName : undefined}
          placeholder={placeholder}
          disabled={disabled}
          value={displayValue}
          autoComplete="off"
          onFocus={() => {
            if (disabled) return;
            setQuery('');
            setOpen(true);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false);
              setQuery('');
            }
          }}
        />
        {(value || isOther) && !disabled && (
          <button
            type="button"
            className="input-group-text bg-white border-start-0 border-end-0 text-muted"
            title={`Clear ${label}`}
            onClick={() => {
              setOpen(false);
              setQuery('');
              onClear();
            }}
          >
            <i className="bi bi-x"></i>
          </button>
        )}
        <button
          type="button"
          className="input-group-text bg-white border-start-0 text-muted"
          disabled={disabled}
          aria-label={`Toggle ${label} dropdown`}
          onClick={() => {
            if (disabled) return;
            setOpen((prev) => {
              const next = !prev;
              if (next) setQuery('');
              return next;
            });
          }}
        >
          <i className={`bi bi-chevron-${open ? 'up' : 'down'} small`}></i>
        </button>
      </div>

      {open && !disabled && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            background: '#fff',
            border: '1px solid #ced4da',
            borderTop: 'none',
            borderRadius: '0 0 8px 8px',
            zIndex: 1055,
            maxHeight: 240,
            overflowY: 'auto',
            boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
          }}
        >
          {filteredOptions.slice(0, 100).map((opt) => {
            const isSelected = !isOther && opt.toLowerCase() === value.trim().toLowerCase();
            return (
              <div
                key={opt}
                onMouseDown={(e) => {
                  e.preventDefault();
                  setOpen(false);
                  setQuery('');
                  onSelectMaster(opt);
                }}
                style={{
                  padding: '8px 12px',
                  cursor: 'pointer',
                  fontSize: '0.85rem',
                  fontWeight: isSelected ? 700 : 500,
                  background: isSelected ? '#fff8e1' : '#fff',
                  color: '#333',
                  borderBottom: '1px solid #f1f3f5',
                }}
                onMouseEnter={(e) => {
                  if (!isSelected) e.currentTarget.style.background = '#f8f9fa';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = isSelected ? '#fff8e1' : '#fff';
                }}
              >
                {opt}
              </div>
            );
          })}
          {filteredOptions.length > 100 && (
            <div className="text-center text-muted py-1 px-2" style={{ fontSize: '0.75rem', background: '#f8f9fa' }}>
              Showing first 100 of {filteredOptions.length} — type alphabets to narrow results
            </div>
          )}
          {filteredOptions.length === 0 && (
            <div className="text-center text-muted py-2 px-3 small">
              No matching {label.toLowerCase()} found
            </div>
          )}
          <div
            onMouseDown={(e) => {
              e.preventDefault();
              setOpen(false);
              setQuery('');
              onSelectOther();
              setTimeout(() => customInputRef.current?.focus(), 0);
            }}
            style={{
              position: 'sticky',
              bottom: 0,
              padding: '9px 12px',
              cursor: 'pointer',
              fontSize: '0.85rem',
              fontWeight: 700,
              color: '#92400e',
              background: '#fffbeb',
              borderTop: '1px solid #fcd34d',
            }}
          >
            + Others (Enter custom {label.toLowerCase()})
          </div>
        </div>
      )}

      {isOther && (
        <input
          ref={customInputRef}
          type="text"
          className={`form-control mt-2${error ? ' is-invalid' : ''}`}
          style={inputStyle}
          name={fieldName}
          placeholder={customPlaceholder}
          value={value}
          onChange={(e) => onCustomChange(e.target.value)}
          autoComplete="off"
        />
      )}

      {error && (
        <small className="text-danger" style={{ fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>
          {error}
        </small>
      )}
    </div>
  );
}
// Gemini-F2_2026-11-28 END
