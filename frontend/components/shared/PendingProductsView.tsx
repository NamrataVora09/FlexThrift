'use client';

import { useEffect, useState, useRef, useMemo } from 'react';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { api } from '@/lib/api';
import { useToast } from '@/lib/toast';
import { confirmToast } from '@/lib/toast-utils';

interface Product {
  id: number; title: string; listing_type: string; original_price: string; price: string;
  rental_deposit: string; rental_cost: string; category: string; color: string; size: string; gender: string;
  used_times: string; usage_label?: string; has_bill: string; description: string; bill_image: string;
  // Gemini-F4_2026-11-28 START
  inclusions?: string;
  exclusions?: string;
  defects_declarations?: string;
  // Gemini-F4_2026-11-28 END
  dispatch_address: string; dispatch_city: string; dispatch_state: string; dispatch_pin_code: string;
  seller_name: string; seller_email: string; seller_mobile: string;
  seller_rating_avg?: string; seller_rating_count?: string; status: string; created_at: string;
  pending_reason?: string | null;
  previous_data?: string | null;
  images?: Array<{ id: number; image_path: string }>;
  orignal_brand?: string; seller_brand?: string; product_number?: string; product_type?: string;
  sub_category?: string; listing_type_category?: string; listing_type_name?: string; listing_category_name?: string;
  allow_alter_fitting?: number; condition_description?: string; fitting_charge?: string;
  suggested_sale_price?: string; suggested_rental_cost?: string; rental_start_date?: string;
  rental_end_date?: string; is_featured?: number; admin_remarks?: string; price_category?: string;
  required_badges?: number; edit_request?: string; specifications?: string;
}

interface EditRequest {
  id: number; product_id: number; original_title: string; listing_type: string;
  seller_name: string; reliability_score: string; created_at: string;
  updated_data: string; temp_images: string; deleted_images_ids: string;
  editor_role?: string;
  seller_rating_avg?: string; seller_rating_count?: string;
  images?: Array<{ id: number; image_path: string }>;
  description?: string;
  // Gemini-F4_2026-11-28 START
  inclusions?: string;
  exclusions?: string;
  defects_declarations?: string;
  // Gemini-F4_2026-11-28 END
  category?: string;
  color?: string;
  listing_type_name?: string;
  used_times?: string;
  usage_label?: string;
  rental_cost?: string;
  rental_deposit?: string;
  price?: string;
  original_price?: string;
  specifications?: string;
}

interface RejectionTemplate {
  id: number;
  template_text: string;
  type: string;
  created_at: string;
  updated_at: string;
}

interface ComparisonData {
  request: any;
  original: any;
  original_images: any[];
  temp_images?: any[];
  deleted_images_ids?: Array<{ id: string | number; image_path: string }>;
}

interface Props { role: string; apiPath: string; showRatings?: boolean; }

const btnApprove: React.CSSProperties = { background: '#ecfdf5', color: '#059669', border: '1px solid #10b981', fontWeight: 700 };
const btnReject: React.CSSProperties = { background: '#fef2f2', color: '#dc2626', border: '1px solid #ef4444', fontWeight: 700 };
const tagBadge: React.CSSProperties = { background: '#f1f5f9', color: '#475569', border: '1px solid #e2e8f0', padding: '4px 10px', borderRadius: 20, fontSize: '0.75rem', fontWeight: 500 };
const BASE = process.env.NEXT_PUBLIC_BACKEND_URL || (process.env.NEXT_PUBLIC_API_URL?.replace('/api/v1', '') || 'http://localhost:8080');


const resolveUrl = (path: string) => {
  if (!path) return '';
  if (path.startsWith('http')) return path;
  if (path.startsWith('uploads/')) return `${BASE}/${path}`;
  return `${BASE}/uploads/products/${path}`;
};

export default function PendingProductsView({ role, apiPath, showRatings = false }: Props) {
  const { toastSuccess, toastError } = useToast();
  const [products, setProducts] = useState<Product[]>([]);
  const [editRequests, setEditRequests] = useState<EditRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [templates, setTemplates] = useState<RejectionTemplate[]>([]);

  function renderCompSection(title: string, items: Array<{ l: string; v: any }>) {
    return (
      <div className="mb-3">
        <h6 className="fw-bold text-muted text-uppercase small border-bottom pb-1 mb-2">{title}</h6>
        <div className="ps-2" style={{ borderLeft: '3px solid #e2e8f0' }}>
          {items.map((item, i) => (
            <div className="mb-2" key={i}><small className="text-muted d-block">{item.l}</small><div className="fw-bold">{item.v}</div></div>
          ))}
        </div>
      </div>
    );
  }

  const renderSpecifications = (specsData: string | object | undefined | null) => {
    if (!specsData) return <div className="text-muted small">None</div>;
    let parsed: Record<string, any> = {};
    if (typeof specsData === 'string') {
      try {
        parsed = JSON.parse(specsData);
      } catch {
        return <div className="small text-muted">{specsData}</div>;
      }
    } else if (typeof specsData === 'object') {
      parsed = specsData as Record<string, any>;
    }

    const keys = Object.keys(parsed).filter(k => parsed[k] !== undefined && parsed[k] !== null && String(parsed[k]).trim() !== '');
    if (keys.length === 0) return <div className="text-muted small">None</div>;

    return (
      <div className="d-flex flex-wrap gap-2 mt-1">
        {keys.map((key) => (
          <div key={key} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '4px 10px', fontSize: '0.75rem' }}>
            <span className="text-muted me-1">{key}:</span>
            <span className="fw-bold">{String(parsed[key])}</span>
          </div>
        ))}
      </div>
    );
  };

  const renderDiffSpecifications = (origSpecsData: string | object | undefined | null, newSpecsData: string | object | undefined | null) => {
    let orig: Record<string, any> = {};
    let updated: Record<string, any> = {};

    if (origSpecsData) {
      if (typeof origSpecsData === 'string') {
        try { orig = JSON.parse(origSpecsData); } catch { }
      } else if (typeof origSpecsData === 'object') { orig = origSpecsData as Record<string, any>; }
    }

    if (newSpecsData) {
      if (typeof newSpecsData === 'string') {
        try { updated = JSON.parse(newSpecsData); } catch { }
      } else if (typeof newSpecsData === 'object') { updated = newSpecsData as Record<string, any>; }
    }

    const allKeys = Array.from(new Set([...Object.keys(orig), ...Object.keys(updated)]));
    if (allKeys.length === 0) return <div className="text-muted small">None</div>;

    return (
      <div className="d-flex flex-wrap gap-2 mt-1">
        {allKeys.map((key) => {
          const oldVal = orig[key] !== undefined ? String(orig[key]) : undefined;
          const newVal = updated[key] !== undefined ? String(updated[key]) : undefined;

          if (oldVal === newVal) {
            return (
              <div key={key} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '4px 10px', fontSize: '0.75rem' }}>
                <span className="text-muted me-1">{key}:</span>
                <span className="fw-bold">{newVal || oldVal}</span>
              </div>
            );
          } else {
            return (
              <div key={key} style={{ background: '#ecfdf5', border: '1px solid #10b981', borderRadius: 8, padding: '4px 10px', fontSize: '0.75rem' }}>
                <span className="text-muted me-1">{key}:</span>
                {oldVal !== undefined ? <span className="text-danger me-1" style={{ textDecoration: 'line-through', opacity: 0.6 }}>{oldVal}</span> : null}
                <span className="fw-bold text-success">{newVal !== undefined ? newVal : 'Removed'}</span>
              </div>
            );
          }
        })}
      </div>
    );
  };

  const renderBillThumbnails = (
    billData: string | string[] | undefined | null,
    badgeConfig?: string | ((path: string) => { badgeText?: string; badgeBg?: string; borderColor?: string; opacity?: number }),
    defaultBadgeBg: string = 'bg-secondary',
    defaultBorderColor: string = '#e2e8f0',
    defaultOpacity: number = 1
  ) => {
    if (!billData) return null;
    let paths: string[] = [];
    if (Array.isArray(billData)) {
      paths = billData;
    } else if (typeof billData === 'string') {
      if (billData.startsWith('[')) {
        try { paths = JSON.parse(billData); } catch { paths = [billData]; }
      } else {
        paths = [billData];
      }
    }

    paths = paths.filter(Boolean);
    if (paths.length === 0) return null;

    return (
      <div className="row g-2 mt-1">
        {paths.map((path, idx) => {
          const fullUrl = resolveUrl(path);
          const isPdf = path.toLowerCase().endsWith('.pdf');

          let badgeText = typeof badgeConfig === 'string' ? badgeConfig : undefined;
          let badgeBg = defaultBadgeBg;
          let borderColor = defaultBorderColor;
          let opacity = defaultOpacity;

          if (typeof badgeConfig === 'function') {
            const config = badgeConfig(path);
            badgeText = config.badgeText;
            badgeBg = config.badgeBg || defaultBadgeBg;
            borderColor = config.borderColor || defaultBorderColor;
            opacity = config.opacity ?? defaultOpacity;
          }

          return (
            <div className="col-6 col-sm-4" key={idx}>
              <div
                onClick={() => window.open(fullUrl, '_blank')}
                title="Click to view full bill document"
                style={{
                  position: 'relative',
                  height: 95,
                  border: `2px solid ${borderColor}`,
                  borderRadius: 10,
                  overflow: 'hidden',
                  cursor: 'pointer',
                  background: '#f8fafc',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'transform 0.15s ease-in-out',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.transform = 'scale(1.03)')}
                onMouseLeave={(e) => (e.currentTarget.style.transform = 'scale(1)')}
              >
                {isPdf ? (
                  <div className="text-center p-2">
                    <i className="bi bi-file-earmark-pdf text-danger" style={{ fontSize: '2rem' }}></i>
                    <span className="d-block text-truncate small fw-bold text-dark" style={{ fontSize: '0.6rem', maxWidth: 90 }}>
                      {path.split('/').pop()}
                    </span>
                  </div>
                ) : (
                  <img
                    src={fullUrl}
                    alt={`Bill ${idx + 1}`}
                    className="w-100 h-100"
                    style={{ objectFit: 'cover', opacity }}
                  />
                )}
                {badgeText && (
                  <span
                    className={`badge ${badgeBg} position-absolute top-0 end-0 m-1 shadow-sm`}
                    style={{ fontSize: '0.55rem', zIndex: 2 }}
                  >
                    {badgeText}
                  </span>
                )}
                <div
                  className="position-absolute bottom-0 start-0 end-0 bg-dark bg-opacity-60 text-white text-center py-1 small"
                  style={{ fontSize: '0.6rem', backdropFilter: 'blur(2px)' }}
                >
                  <i className="bi bi-eye me-1"></i>View Bill
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  // Reject modal
  const [rejectModal, setRejectModal] = useState<{ id: number; title: string; type: 'product' | 'edit_request' | 'admin_edit' } | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);
  const [templateDropdownOpen, setTemplateDropdownOpen] = useState(false);
  const [templateSearchInput, setTemplateSearchInput] = useState('');
  const templateDropdownRef = useRef<HTMLDivElement>(null);

  // Approve modal
  const [approveModal, setApproveModal] = useState<{ id: number; title: string } | null>(null);
  const [approveRemarks, setApproveRemarks] = useState('');

  // Inspector modal
  const [inspecting, setInspecting] = useState<Product | null>(null);
  const [inspectImages, setInspectImages] = useState<Array<{ id: number; image_path: string }>>([]);
  const [imgIdx, setImgIdx] = useState(0);

  // Comparison modal (edit requests)
  const [comparison, setComparison] = useState<ComparisonData | null>(null);
  const comp = comparison as ComparisonData | null;

  // Admin edit diff modal
  const [adminEditDiff, setAdminEditDiff] = useState<Product | null>(null);

  const load = () => {
    setLoading(true);
    const baseApiPath = role === 'super_admin' ? '/superadmin' : '/admin';
    Promise.all([
      api.get<Product[]>(apiPath),
      api.get<EditRequest[]>(`${baseApiPath}/get-edit-requests`),
      api.get<RejectionTemplate[]>(`${baseApiPath}/get-rejection-templates?type=Products`),
    ]).then(([pr, er, tr]) => {
      if (pr.success && pr.data) setProducts(pr.data);
      if (er.success && er.data) setEditRequests(er.data);
      if (tr.success && tr.data) setTemplates(tr.data);
      setLoading(false);
    });
  };

  useEffect(() => { load(); }, [apiPath]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (templateDropdownRef.current && !templateDropdownRef.current.contains(event.target as Node)) {
        setTemplateDropdownOpen(false);
      }
    };
    if (templateDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [templateDropdownOpen]);

  const handleApprove = async () => {
    if (!approveModal) return;
    const res = await api.post(`/shared/approve-product/${approveModal.id}`, { remarks: approveRemarks });
    if (res.success) {
      toastSuccess('product_approve_success', 'Product approved!');
      setApproveModal(null);
      setApproveRemarks('');
      load();
    } else {
      toastError('product_approve_failed', res.message || 'Approval failed');
    }
  };

  const handleReject = async () => {
    if (!rejectModal) return;
    const payload: any = { remarks: rejectReason };
    if (selectedTemplateId) {
      payload.template_id = selectedTemplateId;
    }
    let res: { success: boolean; message?: string } | null = null;
    if (rejectModal.type === 'product') {
      // New product pending approval – uses shared reject-product endpoint with product ID
      res = await api.post<any>(`/shared/reject-product/${rejectModal.id}`, payload);
    } else if (rejectModal.type === 'edit_request') {
      // Seller edit request – id is product_edit_requests.id
      const baseApiPath = role === 'super_admin' ? '/superadmin' : '/admin';
      res = await api.post<any>(`${baseApiPath}/reject-edit-request/${rejectModal.id}`, payload);
    } else {
      // Admin/superadmin direct edit (admin_edit) – id is product ID, use product-level reject endpoint
      const baseApiPath = role === 'super_admin' ? '/superadmin' : '/admin';
      res = await api.post<any>(`${baseApiPath}/reject-admin-edit/${rejectModal.id}`, payload);
    }
    if (!res) return;
    if (res.success) {
      toastSuccess(
        rejectModal.type === 'product' ? 'product_reject_success' : 'edit_request_reject_success',
        rejectModal.type === 'product' ? 'Product rejected' : 'Edit request rejected'
      );
      // Optimistically remove the item from local state immediately so it
      // disappears from the UI right away, without waiting for load() to
      // complete (which caused the "still shows on first try" ghost behaviour).
      if (rejectModal.type === 'product') {
        setProducts(prev => prev.filter(p => p.id !== rejectModal.id));
      } else if (rejectModal.type === 'edit_request') {
        setEditRequests(prev => prev.filter(r => r.id !== rejectModal.id));
      }
      setRejectModal(null);
      setRejectReason('');
      setSelectedTemplateId(null);
      setTemplateSearchInput('');
      load();
    } else {
      toastError(
        rejectModal.type === 'product' ? 'product_reject_failed' : 'edit_request_reject_failed',
        res.message || 'Rejection failed'
      );
    }
  };


  const filteredTemplates = useMemo(() => {
    const q = templateSearchInput.toLowerCase();
    return templates.filter(t => !q || t.template_text.toLowerCase().includes(q));
  }, [templates, templateSearchInput]);

  const openInspector = async (id: number) => {
    const baseApiPath = role === 'super_admin' ? '/superadmin' : '/admin';
    const res = await api.get<any>(`${baseApiPath}/get-product-detail/${id}`);
    if (res.success && res.data) {
      setInspecting(res.data);
      setInspectImages(res.data.images || []);
      setImgIdx(0);
    }
  };

  const openComparison = async (requestId: number) => {
    const baseApiPath = role === 'super_admin' ? '/superadmin' : '/admin';
    const res = await api.get<any>(`${baseApiPath}/get-edit-comparison/${requestId}`);
    if (res.success && res.data) {
      // Parse temp_images if it's a JSON string
      let tempImages: any[] = [];
      if (res.data.temp_images) {
        if (typeof res.data.temp_images === 'string') {
          try {
            tempImages = JSON.parse(res.data.temp_images);
          } catch (e) {
            console.error('Failed to parse temp_images:', e);
            tempImages = [];
          }
        } else {
          tempImages = res.data.temp_images;
        }
      }

      // Parse deleted_images_ids if it's a JSON string
      // New format: Array of {id, image_path} objects
      // Old format: Array of IDs (for backward compatibility)
      let deletedImagesIds: Array<{ id: string | number; image_path: string }> = [];
      if (res.data.deleted_images_ids) {
        if (typeof res.data.deleted_images_ids === 'string') {
          try {
            deletedImagesIds = JSON.parse(res.data.deleted_images_ids);
          } catch (e) {
            console.error('Failed to parse deleted_images_ids:', e);
            deletedImagesIds = [];
          }
        } else {
          deletedImagesIds = res.data.deleted_images_ids;
        }
      }

      // Backend bug workaround: Use previous_data to get original images and calculate temp_images
      let originalImages: any[] = res.data.original_images || [];
      let previousImagePaths: string[] = [];
      let effectiveOriginal = { ...res.data.original };

      if (res.data.request?.previous_data) {
        try {
          const previousData = typeof res.data.request.previous_data === 'string'
            ? JSON.parse(res.data.request.previous_data)
            : res.data.request.previous_data;

          if (previousData && typeof previousData === 'object') {
            effectiveOriginal = { ...effectiveOriginal, ...previousData };
            if (previousData._images && Array.isArray(previousData._images)) {
              previousImagePaths = previousData._images;
              // Map previous image paths to current image objects
              originalImages = previousImagePaths
                .map((path: string) => {
                  return (res.data.original_images || []).find((img: any) => img.image_path === path);
                })
                .filter((img: any) => img !== undefined);
            }
          }
        } catch (e) {
          console.error('Failed to parse previous_data:', e);
        }
      }

      // Calculate temp_images as the difference between current and previous images
      if (tempImages.length === 0 && previousImagePaths.length > 0) {
        const currentImagePaths = (res.data.original_images || []).map((img: any) => img.image_path);
        tempImages = currentImagePaths.filter((path: string) => !previousImagePaths.includes(path));
      }

      const data: ComparisonData = {
        request: res.data.request,
        original: effectiveOriginal,
        original_images: originalImages,
        temp_images: tempImages,
        deleted_images_ids: deletedImagesIds,
      };
      setComparison(data);
    } else {
      console.error('Failed to get comparison:', res);
    }
  };

  const approveEdit = (id: number) => {
    confirmToast('Approve and merge these changes?', async () => {
      const baseApiPath = role === 'super_admin' ? '/superadmin' : '/admin';
      const res = await api.post(`${baseApiPath}/approve-edit-request/${id}`);
      if (res.success) {
        toastSuccess('edit_request_approve_success', 'Edit request approved and merged!');
        setComparison(null);
        load();
      } else {
        toastError('edit_request_approve_failed', res.message || 'Failed to approve');
      }
    }, 'Approve');
  };

  const renderStars = (avg: number, count: number) => (
    <div style={{ fontSize: '0.75rem', color: '#f59e0b' }}>
      {[1, 2, 3, 4, 5].map(i => <i key={i} className={`bi bi-star${i <= Math.round(avg) ? '-fill' : ''}`} style={{ color: i <= Math.round(avg) ? '#f59e0b' : '#cbd5e1' }}></i>)}
      <span className="text-muted small ms-1">({count})</span>
    </div>
  );

  if (loading) return (
    <DashboardLayout requiredRoles={[role]}>
      <div className="text-center py-5"><div className="spinner-border" style={{ color: '#ffc63a' }}></div></div>
    </DashboardLayout>
  );

  //Namrata 15th Sep-Bug209 Start
  //const newUploads = products.filter(p => !p.pending_reason || !['admin_edit', 'seller_edit', 'both_edit'].includes(p.pending_reason));
  const newUploads = products.filter(p => 
    (!p.pending_reason || !['admin_edit', 'seller_edit', 'both_edit'].includes(p.pending_reason)) && 
    String(p.edit_request) !== '1' && 
    p.edit_request !== 'pending'
  );
  //Namrata 15th Sep-Bug209 End
  const adminEdits = products.filter(p => p.pending_reason === 'admin_edit');
  const sellerEdits = products.filter(p => p.pending_reason === 'seller_edit');
  const bothEdits = products.filter(p => p.pending_reason === 'both_edit');

  // Filter edit requests by editor_role
  const adminEditRequests = editRequests.filter(r => r.editor_role === 'admin');
  const sellerEditRequests = editRequests.filter(r => r.editor_role === 'seller' || !r.editor_role);

  const totalItems = newUploads.length + adminEditRequests.length + (sellerEditRequests.length > 0 ? sellerEditRequests.length : sellerEdits.length) + bothEdits.length;

  return (
    <DashboardLayout requiredRoles={[role]}>
      <div className="container-fluid">
        {/* Header */}
        <header className="d-flex justify-content-between align-items-center mb-5">
          <div>
            <h2 className="fw-bold mb-1">Pending Approvals</h2>
            <p className="text-muted small mb-0">Carefully review the catalog submissions before making them live.</p>
          </div>
          <div className="badge px-3 py-2 rounded-pill" style={{ background: 'rgba(255,198,58,0.1)', color: '#ffc63a', fontSize: '0.85rem' }}>
            <i className="bi bi-layers me-1"></i>{totalItems} Items
          </div>
        </header>

        {totalItems > 0 ? (
          <>
            {/* ── New Uploads ── */}
            {newUploads.length > 0 && (
              <>
                <div className="mb-4 d-flex align-items-center gap-2">
                  <span className="badge rounded-pill" style={{ background: '#ffc63a', color: '#212529', fontWeight: 600 }}>New Uploads</span>
                  <hr className="flex-grow-1 opacity-25" />
                </div>
                <div className="row g-4 mb-5">
                  {newUploads.map((p) => (
                    <div className="col-md-6 col-xxl-4" key={p.id}>
                      <div style={{ border: 'none', borderRadius: 20, background: '#fff', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)', overflow: 'hidden', transition: 'transform 0.3s', height: '100%', display: 'flex', flexDirection: 'column' }}
                        onMouseEnter={(e) => e.currentTarget.style.transform = 'translateY(-8px)'}
                        onMouseLeave={(e) => e.currentTarget.style.transform = 'translateY(0)'}>
                        {/* Thumbnail */}
                        <div style={{ height: 200, background: '#e2e8f0', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          {p.images && p.images.length > 0 ? (
                            <img src={resolveUrl(p.images[0].image_path)} alt={p.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            <i className="bi bi-image" style={{ fontSize: '3rem', color: '#94a3b8' }}></i>
                          )}
                          <div style={{ position: 'absolute', top: 10, right: 10, display: 'flex', gap: 5 }}>
                            <span className="badge bg-white text-dark shadow-sm px-3 py-2 rounded-pill small">{p.listing_type?.charAt(0).toUpperCase() + p.listing_type?.slice(1) || 'N/A'}</span>
                            {Number(p.has_bill) ? <span style={{ background: '#fef9c3', color: '#854d0e', padding: '4px 10px', borderRadius: 20, fontSize: '0.75rem', fontWeight: 600 }}><i className="bi bi-receipt me-1"></i>Bill</span> : null}
                          </div>
                        </div>
                        {/* Body */}
                        <div style={{ padding: '1.5rem', flexGrow: 1 }}>
                          <div className="d-flex justify-content-between align-items-start mb-3">
                            <h5 className="fw-bold mb-0 text-truncate" style={{ maxWidth: 200 }}>{p.title}</h5>
                            <div className="text-end">
                              <div className="fw-bold fs-5" style={{ color: '#ffc63a' }}>
                                ₹{Number(p.listing_type === 'rent' ? (p.rental_cost || 0) : (p.price || p.original_price || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                {p.listing_type === 'rent' && <small className="ms-1" style={{ fontSize: '0.65rem', textTransform: 'lowercase' }}>/day</small>}
                              </div>
                              {p.listing_type === 'rent' && p.rental_deposit && <small className="text-muted d-block" style={{ fontSize: '0.7rem' }}>+ ₹{Number(p.rental_deposit).toLocaleString('en-IN', { minimumFractionDigits: 2 })} deposit</small>}
                            </div>
                          </div>
                          <div className="mb-3 d-flex flex-wrap gap-2">
                            {p.category && <span style={tagBadge}><i className="bi bi-tag small me-1"></i>{p.category}</span>}
                            {p.color && <span style={tagBadge}><i className="bi bi-palette small me-1"></i>{p.color}</span>}
                            {p.used_times && <span style={tagBadge}>{p.used_times} {p.usage_label || 'Uses'}</span>}
                          </div>
                          <div style={{ background: '#f1f5f9', borderRadius: 12, padding: '10px 15px', marginBottom: '1.25rem' }}>
                            <div className="small text-muted mb-1 fw-bold text-uppercase" style={{ fontSize: '0.65rem', letterSpacing: 0.5 }}>Seller Profile</div>
                            <div className="d-flex align-items-center gap-2">
                              <div style={{ width: 32, height: 32, borderRadius: '50%', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, color: '#3b82f6', border: '1px solid #e2e8f0' }}>{p.seller_name?.charAt(0).toUpperCase()}</div>
                              <div className="flex-grow-1">
                                <div className="fw-bold small">{p.seller_name}</div>
                                {showRatings && renderStars(Number(p.seller_rating_avg || 0), Number(p.seller_rating_count || 0))}
                              </div>
                            </div>
                          </div>
                          {p.description && <p className="small text-muted mb-0" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{p.description}</p>}
                        </div>
                        {/* Actions */}
                        <div style={{ padding: '1.5rem', borderTop: '1px solid #f1f5f9', background: '#fbfcfd' }} className="d-flex flex-column gap-2">
                          <div className="row g-2">
                            <div className="col-6"><button className="btn w-100 py-2 rounded-3 small" style={btnApprove} onClick={() => setApproveModal({ id: p.id, title: p.title })}><i className="bi bi-check-lg me-1"></i>Approve</button></div>
                            <div className="col-6"><button className="btn w-100 py-2 rounded-3 small" style={btnReject} onClick={() => { setRejectModal({ id: p.id, title: p.title, type: 'product' }); setRejectReason(''); }}><i className="bi bi-x-lg me-1"></i>Reject</button></div>
                          </div>
                          <button className="btn btn-white border w-100 py-2 rounded-3 fw-bold shadow-sm small" onClick={() => openInspector(p.id)}>
                            <i className="bi bi-eye me-1"></i> Inspect Product & Images
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* ── Admin Edits Pending ── */}
            {adminEditRequests.length > 0 && (
              <>
                <div className="mb-4 d-flex align-items-center gap-2 mt-5">
                  <span className="badge rounded-pill" style={{ background: '#ffc63a', color: '#212529', fontWeight: 600 }}>Admin Edits Pending</span>
                  <hr className="flex-grow-1 opacity-25" />
                </div>
                <div className="row g-4 mb-5">
                  {adminEditRequests.map((r) => (
                    <div className="col-md-6 col-xxl-4" key={r.id}>
                      <div style={{ border: 'none', borderRadius: 20, background: '#fff', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)', overflow: 'hidden', transition: 'transform 0.3s', height: '100%', display: 'flex', flexDirection: 'column' }}
                        onMouseEnter={(e) => e.currentTarget.style.transform = 'translateY(-8px)'}
                        onMouseLeave={(e) => e.currentTarget.style.transform = 'translateY(0)'}>
                        {/* Thumbnail */}
                        <div style={{ height: 200, background: '#e2e8f0', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          {r.images && r.images.length > 0 ? (
                            <img src={resolveUrl(r.images[0].image_path)} alt={r.original_title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            <i className="bi bi-image" style={{ fontSize: '3rem', color: '#94a3b8' }}></i>
                          )}
                          <div style={{ position: 'absolute', top: 10, right: 10, display: 'flex', gap: 5 }}>
                            <span className="badge bg-white text-dark shadow-sm px-3 py-2 rounded-pill small">{r.listing_type_name || (r.listing_type?.charAt(0).toUpperCase() + r.listing_type?.slice(1))}</span>
                            <span className="badge bg-white text-dark shadow-sm px-3 py-2 rounded-pill small">ADMIN EDIT</span>
                          </div>
                        </div>
                        {/* Body */}
                        <div style={{ padding: '1.5rem', flexGrow: 1 }}>
                          <div className="d-flex justify-content-between align-items-start mb-3">
                            <h5 className="fw-bold mb-0 text-truncate" style={{ maxWidth: 200 }}>{r.original_title}</h5>
                            <div className="text-end">
                              <div className="fw-bold fs-5" style={{ color: '#ffc63a' }}>
                                ₹{Number(r.listing_type === 'rent' ? (r.rental_cost || 0) : (r.price || r.original_price || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                {r.listing_type === 'rent' && <small className="ms-1" style={{ fontSize: '0.65rem', textTransform: 'lowercase' }}>/day</small>}
                              </div>
                              {r.listing_type === 'rent' && r.rental_deposit && <small className="text-muted d-block" style={{ fontSize: '0.7rem' }}>+ ₹{Number(r.rental_deposit).toLocaleString('en-IN', { minimumFractionDigits: 2 })} deposit</small>}
                            </div>
                          </div>
                          <div className="mb-3 d-flex flex-wrap gap-2">
                            {r.category && <span style={tagBadge}><i className="bi bi-tag small me-1"></i>{r.category}</span>}
                            {r.color && <span style={tagBadge}><i className="bi bi-palette small me-1"></i>{r.color}</span>}
                            {r.used_times && <span style={tagBadge}>{r.used_times} {r.usage_label || 'Uses'}</span>}
                          </div>
                          <div style={{ background: '#f1f5f9', borderRadius: 12, padding: '10px 15px', marginBottom: '1.25rem' }}>
                            <div className="small text-muted mb-1 fw-bold text-uppercase" style={{ fontSize: '0.65rem', letterSpacing: 0.5 }}>Seller Profile</div>
                            <div className="d-flex align-items-center gap-2">
                              <div style={{ width: 32, height: 32, borderRadius: '50%', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, color: '#3b82f6', border: '1px solid #e2e8f0' }}>{r.seller_name?.charAt(0).toUpperCase()}</div>
                              <div className="flex-grow-1">
                                <div className="fw-bold small">{r.seller_name}</div>
                                {showRatings && renderStars(Number(r.seller_rating_avg || 0), Number(r.seller_rating_count || 0))}
                              </div>
                            </div>
                          </div>
                          {r.description && <p className="small text-muted mb-0" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{r.description}</p>}
                        </div>
                        {/* Actions */}
                        <div style={{ padding: '1.5rem', borderTop: '1px solid #f1f5f9', background: '#fbfcfd' }} className="d-flex flex-column gap-2">
                          <div className="row g-2">
                            <div className="col-6"><button className="btn w-100 py-2 rounded-3 small" style={btnApprove} onClick={() => openComparison(r.id)}><i className="bi bi-eye me-1"></i>Review</button></div>
                            <div className="col-6"><button className="btn w-100 py-2 rounded-3 small" style={btnReject} onClick={() => { setRejectModal({ id: r.id, title: r.original_title, type: 'edit_request' }); setRejectReason(''); }}><i className="bi bi-x-lg me-1"></i>Reject</button></div>
                          </div>
                          <button className="btn btn-white border w-100 py-2 rounded-3 fw-bold shadow-sm small" onClick={() => openComparison(r.id)}>
                            <i className="bi bi-arrow-left-right me-1"></i> Review Changes & Act
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* ── Seller Edits Pending ── */}
            {(sellerEditRequests.length > 0 || sellerEdits.length > 0) && (
              <>
                <div className="mb-4 d-flex align-items-center gap-2 mt-5">
                  <span className="badge rounded-pill" style={{ background: '#ffc63a', color: '#212529', fontWeight: 600 }}>Seller Edit Requests</span>
                  <hr className="flex-grow-1 opacity-25" />
                </div>
                <div className="row g-4 mb-5">
                  {(sellerEditRequests.length > 0 ? sellerEditRequests : sellerEdits).map((r: any) => {
                    const reqId = r.id;
                    const isEditReq = sellerEditRequests.length > 0 || Boolean(r.product_id);
                    const title = r.title || r.original_title || 'Untitled Product';
                    const isRent = r.listing_type === 'rent';
                    const price = isRent ? (r.rental_cost || 0) : (r.price || r.original_price || 0);

                    return (
                      <div className="col-md-6 col-xxl-4" key={r.id}>
                        <div style={{ border: 'none', borderRadius: 20, background: '#fff', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)', overflow: 'hidden', transition: 'transform 0.3s', height: '100%', display: 'flex', flexDirection: 'column' }}
                          onMouseEnter={(e) => e.currentTarget.style.transform = 'translateY(-8px)'}
                          onMouseLeave={(e) => e.currentTarget.style.transform = 'translateY(0)'}>
                          {/* Thumbnail */}
                          <div style={{ height: 200, background: '#e2e8f0', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            {r.images && r.images.length > 0 ? (
                              <img src={resolveUrl(r.images[0].image_path)} alt={title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            ) : (
                              <i className="bi bi-image" style={{ fontSize: '3rem', color: '#94a3b8' }}></i>
                            )}
                            <div style={{ position: 'absolute', top: 10, right: 10, display: 'flex', gap: 5 }}>
                              <span className="badge bg-white text-dark shadow-sm px-3 py-2 rounded-pill small">{r.listing_type?.charAt(0).toUpperCase() + r.listing_type?.slice(1) || 'N/A'}</span>
                              <span className="badge bg-white text-dark shadow-sm px-3 py-2 rounded-pill small">SELLER EDIT</span>
                            </div>
                          </div>
                          {/* Body */}
                          <div style={{ padding: '1.5rem', flexGrow: 1 }}>
                            <div className="d-flex justify-content-between align-items-start mb-3">
                              <h5 className="fw-bold mb-0 text-truncate" style={{ maxWidth: 200 }}>{title}</h5>
                              <div className="text-end">
                                <div className="fw-bold fs-5" style={{ color: '#ffc63a' }}>
                                  ₹{Number(price).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                  {isRent && <small className="ms-1" style={{ fontSize: '0.65rem', textTransform: 'lowercase' }}>/day</small>}
                                </div>
                                {isRent && r.rental_deposit && <small className="text-muted d-block" style={{ fontSize: '0.7rem' }}>+ ₹{Number(r.rental_deposit).toLocaleString('en-IN', { minimumFractionDigits: 2 })} deposit</small>}
                              </div>
                            </div>
                            <div className="mb-3 d-flex flex-wrap gap-2">
                              {r.category && <span style={tagBadge}><i className="bi bi-tag small me-1"></i>{r.category}</span>}
                              {r.color && <span style={tagBadge}><i className="bi bi-palette small me-1"></i>{r.color}</span>}
                              {r.used_times !== undefined && r.used_times !== null && <span style={tagBadge}>{r.used_times} {r.usage_label || 'Uses'}</span>}
                            </div>
                            <div style={{ background: '#f1f5f9', borderRadius: 12, padding: '10px 15px', marginBottom: '1.25rem' }}>
                              <div className="small text-muted mb-1 fw-bold text-uppercase" style={{ fontSize: '0.65rem', letterSpacing: 0.5 }}>Seller Profile</div>
                              <div className="d-flex align-items-center gap-2">
                                <div style={{ width: 32, height: 32, borderRadius: '50%', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, color: '#3b82f6', border: '1px solid #e2e8f0' }}>{r.seller_name?.charAt(0).toUpperCase()}</div>
                                <div className="flex-grow-1">
                                  <div className="fw-bold small">{r.seller_name}</div>
                                  {showRatings && renderStars(Number(r.seller_rating_avg || 0), Number(r.seller_rating_count || 0))}
                                </div>
                              </div>
                            </div>
                            {r.description && <p className="small text-muted mb-0" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{r.description}</p>}
                          </div>
                          {/* Actions */}
                          <div style={{ padding: '1.5rem', borderTop: '1px solid #f1f5f9', background: '#fbfcfd' }} className="d-flex flex-column gap-2">
                            <div className="row g-2">
                              <div className="col-6">
                                <button className="btn w-100 py-2 rounded-3 small" style={btnApprove} onClick={() => isEditReq ? approveEdit(reqId) : setApproveModal({ id: reqId, title })}>
                                  <i className="bi bi-check-lg me-1"></i>Approve
                                </button>
                              </div>
                              <div className="col-6">
                                <button className="btn w-100 py-2 rounded-3 small" style={btnReject} onClick={() => { setRejectModal({ id: reqId, title, type: isEditReq ? 'edit_request' : 'product' }); setRejectReason(''); }}>
                                  <i className="bi bi-x-lg me-1"></i>Reject
                                </button>
                              </div>
                            </div>
                            {isEditReq ? (
                              <button className="btn btn-white border w-100 py-2 rounded-3 fw-bold shadow-sm small" onClick={() => openComparison(reqId)}>
                                <i className="bi bi-arrow-left-right me-1"></i> Review Changes & Act
                              </button>
                            ) : (
                              <button className="btn btn-white border w-100 py-2 rounded-3 fw-bold shadow-sm small" onClick={() => openInspector(reqId)}>
                                <i className="bi bi-eye me-1"></i> Inspect Product & Images
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* ── Both User Edits Pending ── */}
            {bothEdits.length > 0 && (
              <>
                <div className="mb-4 d-flex align-items-center gap-2 mt-5">
                  <span className="badge rounded-pill" style={{ background: '#ffc63a', color: '#212529', fontWeight: 600 }}>Both User Edits Pending</span>
                  <hr className="flex-grow-1 opacity-25" />
                </div>
                <div className="row g-4 mb-5">
                  {bothEdits.map((p) => (
                    <div className="col-md-6 col-xxl-4" key={p.id}>
                      <div style={{ border: 'none', borderRadius: 20, background: '#fff', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)', overflow: 'hidden', transition: 'transform 0.3s', height: '100%', display: 'flex', flexDirection: 'column' }}
                        onMouseEnter={(e) => e.currentTarget.style.transform = 'translateY(-8px)'}
                        onMouseLeave={(e) => e.currentTarget.style.transform = 'translateY(0)'}>
                        {/* Thumbnail */}
                        <div style={{ height: 200, background: '#e2e8f0', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          {p.images && p.images.length > 0 ? (
                            <img src={resolveUrl(p.images[0].image_path)} alt={p.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            <i className="bi bi-image" style={{ fontSize: '3rem', color: '#94a3b8' }}></i>
                          )}
                          <div style={{ position: 'absolute', top: 10, right: 10, display: 'flex', gap: 5 }}>
                            <span className="badge bg-white text-dark shadow-sm px-3 py-2 rounded-pill small">{p.listing_type?.charAt(0).toUpperCase() + p.listing_type?.slice(1) || 'N/A'}</span>
                            <span className="badge bg-white text-dark shadow-sm px-3 py-2 rounded-pill small">PENDING EDIT</span>
                          </div>
                        </div>
                        {/* Body */}
                        <div style={{ padding: '1.5rem', flexGrow: 1 }}>
                          <div className="d-flex justify-content-between align-items-start mb-3">
                            <h5 className="fw-bold mb-0 text-truncate" style={{ maxWidth: 200 }}>{p.title}</h5>
                            <div className="text-end">
                              <div className="fw-bold fs-5" style={{ color: '#ffc63a' }}>
                                ₹{Number(p.listing_type === 'rent' ? (p.rental_cost || 0) : (p.price || p.original_price || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                {p.listing_type === 'rent' && <small className="ms-1" style={{ fontSize: '0.65rem', textTransform: 'lowercase' }}>/day</small>}
                              </div>
                              {p.listing_type === 'rent' && p.rental_deposit && <small className="text-muted d-block" style={{ fontSize: '0.7rem' }}>+ ₹{Number(p.rental_deposit).toLocaleString('en-IN', { minimumFractionDigits: 2 })} deposit</small>}
                            </div>
                          </div>
                          <div className="mb-3 d-flex flex-wrap gap-2">
                            {p.category && <span style={tagBadge}><i className="bi bi-tag small me-1"></i>{p.category}</span>}
                            {p.color && <span style={tagBadge}><i className="bi bi-palette small me-1"></i>{p.color}</span>}
                            {p.used_times && <span style={tagBadge}>{p.used_times} {p.usage_label || 'Uses'}</span>}
                          </div>
                          <div style={{ background: '#f1f5f9', borderRadius: 12, padding: '10px 15px', marginBottom: '1.25rem' }}>
                            <div className="small text-muted mb-1 fw-bold text-uppercase" style={{ fontSize: '0.65rem', letterSpacing: 0.5 }}>Seller Profile</div>
                            <div className="d-flex align-items-center gap-2">
                              <div style={{ width: 32, height: 32, borderRadius: '50%', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, color: '#3b82f6', border: '1px solid #e2e8f0' }}>{p.seller_name?.charAt(0).toUpperCase()}</div>
                              <div className="flex-grow-1">
                                <div className="fw-bold small">{p.seller_name}</div>
                                {showRatings && renderStars(Number(p.seller_rating_avg || 0), Number(p.seller_rating_count || 0))}
                              </div>
                            </div>
                          </div>
                          {p.description && <p className="small text-muted mb-0" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{p.description}</p>}
                        </div>
                        {/* Actions */}
                        <div style={{ padding: '1.5rem', borderTop: '1px solid #f1f5f9', background: '#fbfcfd' }} className="d-flex flex-column gap-2">
                          <div className="row g-2">
                            <div className="col-6"><button className="btn w-100 py-2 rounded-3 small" style={btnApprove} onClick={() => setApproveModal({ id: p.id, title: p.title })}><i className="bi bi-check-lg me-1"></i>Approve</button></div>
                            <div className="col-6"><button className="btn w-100 py-2 rounded-3 small" style={btnReject} onClick={() => { setRejectModal({ id: p.id, title: p.title, type: 'product' }); setRejectReason(''); }}><i className="bi bi-x-lg me-1"></i>Reject</button></div>
                          </div>
                          <button className="btn btn-white border w-100 py-2 rounded-3 fw-bold shadow-sm small" onClick={() => setAdminEditDiff(p)}>
                            <i className="bi bi-arrow-left-right me-1"></i> Review Changes & Act
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}



          </>
        ) : (
          <div className="text-center py-5 bg-white rounded-4 shadow-sm">
            <i className="bi bi-emoji-smile text-success" style={{ fontSize: '5rem' }}></i>
            <h4 className="mt-3 fw-bold">Platform is Clean!</h4>
            <p className="text-muted">No pending products or edit requests currently waiting for your review.</p>
            <a href={`/${role === 'super_admin' ? 'superadmin' : role}`} className="btn rounded-pill px-5 sa-filter-btn" style={{ background: '#ffc63a', color: '#212529', fontWeight: 600, border: 'none' }}>Back to Home</a>
          </div>
        )}
      </div>

      {/* ══ Reject Modal ══ */}
      {rejectModal && (
        <div className="modal d-block" tabIndex={-1} style={{ background: 'rgba(0,0,0,0.5)', zIndex: 9999 }} onClick={() => setRejectModal(null)}>
          <div className="modal-dialog modal-dialog-centered" onClick={(e) => e.stopPropagation()}>
            <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '1rem' }}>
              <div className="modal-header" style={{ borderBottom: '2px solid #ef4444', padding: '1rem 1.25rem' }}>
                <h5 className="modal-title fw-bold"><i className="bi bi-x-octagon me-2 text-danger"></i>Reject: {rejectModal.title}</h5>
                <button type="button" className="btn-close" onClick={() => setRejectModal(null)}></button>
              </div>
              <div className="modal-body p-4">
                {/* Template Selection */}
                <div className="mb-3">
                  <label className="form-label fw-bold small">Rejection Template (Optional)</label>
                  <div style={{ position: 'relative' }} ref={templateDropdownRef}>
                    <div
                      onClick={() => setTemplateDropdownOpen(!templateDropdownOpen)}
                      style={{
                        background: '#f8f9fa',
                        border: '1px solid #e7eaf3',
                        borderRadius: '0.5rem',
                        padding: '0.6rem 1rem',
                        cursor: 'pointer',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        userSelect: 'none'
                      }}
                    >
                      <span>{selectedTemplateId ? templates.find(t => t.id === selectedTemplateId)?.template_text : 'Select a template...'}</span>
                      <i className={`bi bi-chevron-down`} style={{ fontSize: '0.75rem', transform: templateDropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}></i>
                    </div>

                    {templateDropdownOpen && (
                      <div
                        style={{
                          position: 'absolute',
                          top: 'calc(100% + 4px)',
                          left: 0,
                          right: 0,
                          background: '#fff',
                          border: '1px solid #e7eaf3',
                          borderRadius: '0.5rem',
                          boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                          zIndex: 1000,
                          maxHeight: 280,
                          overflowY: 'auto'
                        }}
                      >
                        <div style={{ padding: '0.5rem', borderBottom: '1px solid #e7eaf3', position: 'sticky', top: 0, background: '#fff' }}>
                          <input
                            type="text"
                            placeholder="Search templates..."
                            value={templateSearchInput}
                            onChange={(e) => setTemplateSearchInput(e.target.value)}
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              width: '100%',
                              padding: '0.5rem 0.75rem',
                              border: '1px solid #e7eaf3',
                              borderRadius: '0.4rem',
                              fontSize: '0.875rem',
                              outline: 'none'
                            }}
                            onFocus={(e) => e.target.style.borderColor = '#dc2626'}
                            onBlur={(e) => e.target.style.borderColor = '#e7eaf3'}
                            autoFocus
                          />
                        </div>

                        <div>
                          <div
                            onClick={() => {
                              setSelectedTemplateId(null);
                              setTemplateSearchInput('');
                              setTemplateDropdownOpen(false);
                              setRejectReason('');
                            }}
                            style={{
                              padding: '0.75rem 1rem',
                              cursor: 'pointer',
                              background: selectedTemplateId === null ? '#fef2f2' : 'transparent',
                              borderLeft: selectedTemplateId === null ? '3px solid #dc2626' : '3px solid transparent',
                              fontSize: '0.875rem',
                              transition: 'all 0.15s'
                            }}
                            onMouseEnter={(e) => {
                              if (selectedTemplateId !== null) e.currentTarget.style.background = '#f8f9fa';
                            }}
                            onMouseLeave={(e) => {
                              if (selectedTemplateId !== null) e.currentTarget.style.background = 'transparent';
                            }}
                          >
                            None
                          </div>

                          {filteredTemplates.map(t => (
                            <div
                              key={t.id}
                              onClick={() => {
                                setSelectedTemplateId(t.id);
                                setTemplateSearchInput('');
                                setTemplateDropdownOpen(false);
                                setRejectReason(t.template_text);
                              }}
                              style={{
                                padding: '0.75rem 1rem',
                                cursor: 'pointer',
                                background: selectedTemplateId === t.id ? '#fef2f2' : 'transparent',
                                borderLeft: selectedTemplateId === t.id ? '3px solid #dc2626' : '3px solid transparent',
                                fontSize: '0.875rem',
                                transition: 'all 0.15s',
                                borderBottom: '1px solid #f1f5f9'
                              }}
                              onMouseEnter={(e) => {
                                if (selectedTemplateId !== t.id) e.currentTarget.style.background = '#f8f9fa';
                              }}
                              onMouseLeave={(e) => {
                                if (selectedTemplateId !== t.id) e.currentTarget.style.background = 'transparent';
                              }}
                            >
                              <div className="fw-bold small">{t.template_text.substring(0, 50)}{t.template_text.length > 50 ? '...' : ''}</div>
                              <div className="text-muted small" style={{ fontSize: '0.7rem', marginTop: '2px' }}>{t.template_text.substring(0, 60)}...</div>
                            </div>
                          ))}

                          {filteredTemplates.length === 0 && (
                            <div style={{ padding: '1.5rem', textAlign: 'center', color: '#adb5bd', fontSize: '0.875rem' }}>
                              No templates found
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Custom Reason */}
                <label className="form-label fw-bold small">Custom Reason (Optional)</label>
                <textarea className="form-control" rows={3} placeholder="Add custom notes..." value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} style={{ background: '#f8f9fa', border: '1px solid #e7eaf3', borderRadius: '0.5rem' }} />
              </div>
              <div className="modal-footer border-0 p-4 pt-0">
                <button className="btn btn-light" onClick={() => setRejectModal(null)}>Cancel</button>
                <button className="btn" style={btnReject} onClick={handleReject}><i className="bi bi-x-lg me-1"></i>Confirm Rejection</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══ Approve Modal ══ */}
      {approveModal && (
        <div className="modal d-block" tabIndex={-1} style={{ background: 'rgba(0,0,0,0.5)', zIndex: 9999 }} onClick={() => setApproveModal(null)}>
          <div className="modal-dialog modal-dialog-centered" onClick={(e) => e.stopPropagation()}>
            <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '1rem' }}>
              <div className="modal-header" style={{ borderBottom: '2px solid #ffc63a', padding: '1rem 1.25rem' }}>
                <h5 className="modal-title fw-bold"><i className="bi bi-check-circle me-2" style={{ color: '#ffc63a' }}></i>Approve: {approveModal.title}</h5>
                <button type="button" className="btn-close" onClick={() => setApproveModal(null)}></button>
              </div>
              <div className="modal-body p-4">
                <label className="form-label fw-bold small">Comments (Optional)</label>
                <textarea className="form-control" rows={3} placeholder="Add any notes or remarks..." value={approveRemarks} onChange={(e) => setApproveRemarks(e.target.value)} style={{ background: '#f8f9fa', border: '1px solid #e7eaf3', borderRadius: '0.5rem' }} />
              </div>
              <div className="modal-footer border-0 p-4 pt-0">
                <button className="btn btn-light" onClick={() => setApproveModal(null)}>Cancel</button>
                <button className="btn" style={btnApprove} onClick={handleApprove}><i className="bi bi-check-lg me-1"></i>Approve Product</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══ Inspector Modal ══ */}
      {inspecting && (
        <div className="modal d-block" tabIndex={-1} style={{ background: 'rgba(0,0,0,0.5)', zIndex: 9999 }} onClick={() => setInspecting(null)}>
          <div className="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable" onClick={(e) => e.stopPropagation()}>
            <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '1rem', overflow: 'hidden' }}>
              <div className="modal-header border-bottom p-3 px-4">
                <div className="d-flex align-items-center gap-2 flex-wrap">
                  <h5 className="modal-title fw-bold mb-0">{inspecting.title}</h5>
                  {inspecting.product_number && (
                    <span className="badge bg-dark text-white rounded-pill px-3 py-1 small">#{inspecting.product_number}</span>
                  )}
                  <span className="badge bg-warning text-dark rounded-pill px-3 py-1 small text-uppercase font-monospace fw-bold">
                    {inspecting.listing_type || 'N/A'}
                  </span>
                  {inspecting.category && (
                    <span className="badge bg-light text-dark border rounded-pill px-3 py-1 small">{inspecting.category}</span>
                  )}
                  {Number(inspecting.has_bill) ? (
                    <span className="badge bg-success bg-opacity-10 text-success border border-success rounded-pill px-3 py-1 small"><i className="bi bi-receipt me-1"></i>Verified Bill</span>
                  ) : (
                    <span className="badge bg-secondary bg-opacity-10 text-secondary border rounded-pill px-3 py-1 small"><i className="bi bi-file-earmark-x me-1"></i>No Bill</span>
                  )}
                </div>
                <button type="button" className="btn-close ms-auto" onClick={() => setInspecting(null)}></button>
              </div>
              <div className="modal-body p-4 bg-light bg-opacity-50">
                <div className="row g-4">
                  {/* Left Column: Media & Seller */}
                  <div className="col-lg-5">
                    {/* Image Gallery */}
                    <div className="bg-white p-3 rounded-4 border shadow-sm mb-4">
                      <div className="rounded-3 overflow-hidden border" style={{ position: 'relative', background: '#f8fafc', minHeight: 320, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        {inspectImages.length > 0 ? (
                          <img src={resolveUrl(inspectImages[imgIdx]?.image_path)} alt={inspecting.title} style={{ maxWidth: '100%', maxHeight: 380, objectFit: 'contain' }} />
                        ) : (
                          <div className="text-muted text-center p-4"><i className="bi bi-image" style={{ fontSize: '3.5rem', opacity: 0.3 }}></i><p className="small mt-2">No images uploaded</p></div>
                        )}
                      </div>
                      {inspectImages.length > 1 && (
                        <>
                          <div className="d-flex justify-content-between align-items-center mt-3">
                            <button className="btn btn-sm btn-outline-secondary rounded-pill px-3" onClick={() => setImgIdx((i) => (i - 1 + inspectImages.length) % inspectImages.length)}><i className="bi bi-chevron-left me-1"></i>Prev</button>
                            <span className="small fw-bold text-muted">{imgIdx + 1} of {inspectImages.length}</span>
                            <button className="btn btn-sm btn-outline-secondary rounded-pill px-3" onClick={() => setImgIdx((i) => (i + 1) % inspectImages.length)}>Next<i className="bi bi-chevron-right ms-1"></i></button>
                          </div>
                          <div className="d-flex gap-2 mt-3 overflow-x-auto pb-1" style={{ maxWidth: '100%' }}>
                            {inspectImages.map((img, i) => (
                              <div
                                key={i}
                                onClick={() => setImgIdx(i)}
                                style={{
                                  width: 54, height: 54, minWidth: 54, borderRadius: 8, overflow: 'hidden', cursor: 'pointer',
                                  border: i === imgIdx ? '2px solid #ffc63a' : '1px solid #e2e8f0', opacity: i === imgIdx ? 1 : 0.6
                                }}
                              >
                                <img src={resolveUrl(img.image_path)} className="w-100 h-100" style={{ objectFit: 'cover' }} alt="" />
                              </div>
                            ))}
                          </div>
                        </>
                      )}
                    </div>

                    {/* Bill Section */}
                    <div className="bg-white p-3 rounded-4 border shadow-sm mb-4">
                      <div className="fw-bold small text-muted text-uppercase mb-2 d-flex align-items-center justify-content-between">
                        <span><i className="bi bi-receipt me-1 text-primary"></i>Bill Document</span>
                        {Number(inspecting.has_bill) ? (
                          <span className="badge bg-success-subtle text-success border border-success-subtle rounded-pill">Yes</span>
                        ) : (
                          <span className="badge bg-secondary-subtle text-secondary rounded-pill">No Bill</span>
                        )}
                      </div>
                      {Number(inspecting.has_bill) && inspecting.bill_image ? (
                        renderBillThumbnails(inspecting.bill_image, 'VERIFIED BILL', 'bg-warning text-dark', '#f59e0b', 1)
                      ) : (
                        <div className="p-3 bg-light rounded-3 text-center text-muted small"><i className="bi bi-file-earmark-x me-1"></i>No bill uploaded for this item</div>
                      )}
                    </div>

                    {/* Seller Profile Card */}
                    <div className="bg-white p-3 rounded-4 border shadow-sm">
                      <div className="small text-muted fw-bold text-uppercase mb-2 d-block" style={{ fontSize: '0.65rem', letterSpacing: 0.5 }}>Seller Information</div>
                      <div className="d-flex align-items-center gap-3">
                        <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'linear-gradient(135deg, #ffc63a 0%, #f59e0b 100%)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '1.1rem', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)' }}>
                          {inspecting.seller_name?.charAt(0).toUpperCase()}
                        </div>
                        <div className="flex-grow-1 min-w-0">
                          <div className="fw-bold text-truncate">{inspecting.seller_name}</div>
                          {showRatings && renderStars(Number(inspecting.seller_rating_avg || 0), Number(inspecting.seller_rating_count || 0))}
                        </div>
                      </div>
                      <hr className="my-2 opacity-25" />
                      {role === 'super_admin' ? (
                        <div className="row g-2 small">
                          <div className="col-12"><span className="text-muted me-2"><i className="bi bi-envelope me-1"></i>Email:</span><span className="fw-semibold">{inspecting.seller_email || 'N/A'}</span></div>
                          <div className="col-12"><span className="text-muted me-2"><i className="bi bi-telephone me-1"></i>Mobile:</span><span className="fw-semibold">{inspecting.seller_mobile || 'N/A'}</span></div>
                        </div>
                      ) : (
                        <div className="text-muted small fst-italic"><i className="bi bi-lock me-1"></i>Contact details restricted to Super Admin</div>
                      )}
                    </div>
                  </div>

                  {/* Right Column: Detailed Product Data */}
                  <div className="col-lg-7">
                    {/* Full Description */}
                    <div className="bg-white p-3 rounded-4 border shadow-sm mb-4">
                      <label className="text-muted small fw-bold text-uppercase mb-1 d-block" style={{ fontSize: '0.65rem', letterSpacing: 0.5 }}><i className="bi bi-card-text me-1 text-primary"></i>Full Description</label>
                      <div className="p-3 bg-light rounded-3 small text-dark" style={{ minHeight: 80, whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
                        {inspecting.description || 'No description provided.'}
                      </div>
                      {/* Gemini-F4_2026-11-28 START */}
                      {(inspecting.inclusions || inspecting.exclusions || inspecting.defects_declarations) && (
                        <div className="row g-2 mt-2">
                          <div className="col-md-6">
                            <label className="text-muted small fw-bold text-uppercase mb-1 d-block" style={{ fontSize: '0.6rem' }}>Inclusions</label>
                            <div className="p-2 bg-light rounded-3 small text-dark" style={{ whiteSpace: 'pre-wrap' }}>
                              {inspecting.inclusions || 'Not specified'}
                            </div>
                          </div>
                          <div className="col-md-6">
                            <label className="text-muted small fw-bold text-uppercase mb-1 d-block" style={{ fontSize: '0.6rem' }}>Exclusions</label>
                            <div className="p-2 bg-light rounded-3 small text-dark" style={{ whiteSpace: 'pre-wrap' }}>
                              {inspecting.exclusions || 'Not specified'}
                            </div>
                          </div>
                          <div className="col-12">
                            <label className="text-muted small fw-bold text-uppercase mb-1 d-block" style={{ fontSize: '0.6rem' }}>Any Defects / Declarations</label>
                            <div className="p-2 rounded-3 small text-dark" style={{ background: '#fffbeb', border: '1px solid #fde68a', whiteSpace: 'pre-wrap' }}>
                              {inspecting.defects_declarations || 'Not specified'}
                            </div>
                          </div>
                        </div>
                      )}
                      {/* Gemini-F4_2026-11-28 END */}
                    </div>

                    {/* Overview & Categorization */}
                    <div className="bg-white p-3 rounded-4 border shadow-sm mb-4">
                      <h6 className="fw-bold text-uppercase small text-muted border-bottom pb-2 mb-3" style={{ fontSize: '0.7rem', letterSpacing: 0.5 }}>
                        <i className="bi bi-diagram-3 me-1 text-primary"></i>Categorization & Identification
                      </h6>
                      <div className="row g-2">
                        <div className="col-6 col-sm-4"><div className="p-2 bg-light rounded-3"><label className="text-muted small fw-semibold text-uppercase d-block" style={{ fontSize: '0.6rem' }}>Product Code</label><div className="fw-bold small">{inspecting.product_number || 'N/A'}</div></div></div>
                        <div className="col-6 col-sm-4"><div className="p-2 bg-light rounded-3"><label className="text-muted small fw-semibold text-uppercase d-block" style={{ fontSize: '0.6rem' }}>Listing</label><div className="fw-bold small text-capitalize">{inspecting.listing_type || 'N/A'}</div></div></div>
                        <div className="col-6 col-sm-4"><div className="p-2 bg-light rounded-3"><label className="text-muted small fw-semibold text-uppercase d-block" style={{ fontSize: '0.6rem' }}>Listing Type</label><div className="fw-bold small text-capitalize">{inspecting.listing_type_category || inspecting.listing_category_name || inspecting.listing_type_name || 'N/A'}</div></div></div>
                        <div className="col-6 col-sm-4"><div className="p-2 bg-light rounded-3"><label className="text-muted small fw-semibold text-uppercase d-block" style={{ fontSize: '0.6rem' }}>Category</label><div className="fw-bold small">{inspecting.category || 'N/A'}</div></div></div>
                        <div className="col-6 col-sm-4"><div className="p-2 bg-light rounded-3"><label className="text-muted small fw-semibold text-uppercase d-block" style={{ fontSize: '0.6rem' }}>Sub Category</label><div className="fw-bold small">{inspecting.sub_category || 'N/A'}</div></div></div>
                        <div className="col-6 col-sm-4"><div className="p-2 bg-light rounded-3"><label className="text-muted small fw-semibold text-uppercase d-block" style={{ fontSize: '0.6rem' }}>Product Type</label><div className="fw-bold small">{inspecting.product_type || 'N/A'}</div></div></div>
                        <div className="col-6 col-sm-4"><div className="p-2 bg-light rounded-3"><label className="text-muted small fw-semibold text-uppercase d-block" style={{ fontSize: '0.6rem' }}>Original Brand</label><div className="fw-bold small">{inspecting.orignal_brand || 'N/A'}</div></div></div>
                        <div className="col-6 col-sm-4"><div className="p-2 bg-light rounded-3"><label className="text-muted small fw-semibold text-uppercase d-block" style={{ fontSize: '0.6rem' }}>Seller Brand</label><div className="fw-bold small">{inspecting.seller_brand || 'N/A'}</div></div></div>
                        <div className="col-6 col-sm-4"><div className="p-2 bg-light rounded-3"><label className="text-muted small fw-semibold text-uppercase d-block" style={{ fontSize: '0.6rem' }}>Gender</label><div className="fw-bold small">{inspecting.gender || 'N/A'}</div></div></div>
                        <div className="col-6 col-sm-4"><div className="p-2 bg-light rounded-3"><label className="text-muted small fw-semibold text-uppercase d-block" style={{ fontSize: '0.6rem' }}>Color</label><div className="fw-bold small">{inspecting.color || 'N/A'}</div></div></div>
                      </div>
                    </div>

                    {/* Pricing & Rental Details */}
                    <div className="bg-white p-3 rounded-4 border shadow-sm mb-4">
                      <h6 className="fw-bold text-uppercase small text-muted border-bottom pb-2 mb-3" style={{ fontSize: '0.7rem', letterSpacing: 0.5 }}>
                        <i className="bi bi-currency-rupee me-1 text-primary"></i>Pricing & Financials
                      </h6>
                      <div className="row g-2">
                        <div className="col-6 col-sm-4"><div className="p-2 bg-light rounded-3"><label className="text-muted small fw-semibold text-uppercase d-block" style={{ fontSize: '0.6rem' }}>Original MRP</label><div className="fw-bold small text-decoration-line-through text-muted">₹{Number(inspecting.original_price || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div></div></div>
                        {inspecting.listing_type !== 'rent' && (
                          <div className="col-6 col-sm-4"><div className="p-2 bg-light rounded-3"><label className="text-muted small fw-semibold text-uppercase d-block" style={{ fontSize: '0.6rem' }}>Selling Price</label><div className="fw-bold small text-success">₹{Number(inspecting.price || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div></div></div>
                        )}
                        {(inspecting.listing_type === 'rent' || inspecting.listing_type === 'both' || inspecting.rental_cost) && (
                          <>
                            <div className="col-6 col-sm-4"><div className="p-2 bg-light rounded-3"><label className="text-muted small fw-semibold text-uppercase d-block" style={{ fontSize: '0.6rem' }}>Daily Rental Cost</label><div className="fw-bold small" style={{ color: '#ffc63a' }}>₹{Number(inspecting.rental_cost || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })} /day</div></div></div>
                            <div className="col-6 col-sm-4"><div className="p-2 bg-light rounded-3"><label className="text-muted small fw-semibold text-uppercase d-block" style={{ fontSize: '0.6rem' }}>Security Deposit</label><div className="fw-bold small">₹{Number(inspecting.rental_deposit || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div></div></div>
                          </>
                        )}
                        {inspecting.suggested_sale_price && parseFloat(inspecting.suggested_sale_price) > 0 && (
                          <div className="col-6 col-sm-4"><div className="p-2 bg-light rounded-3"><label className="text-muted small fw-semibold text-uppercase d-block" style={{ fontSize: '0.6rem' }}>Suggested Sale Price</label><div className="fw-bold small">₹{Number(inspecting.suggested_sale_price).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div></div></div>
                        )}
                        {inspecting.suggested_rental_cost && parseFloat(inspecting.suggested_rental_cost) > 0 && (
                          <div className="col-6 col-sm-4"><div className="p-2 bg-light rounded-3"><label className="text-muted small fw-semibold text-uppercase d-block" style={{ fontSize: '0.6rem' }}>Suggested Rental Cost</label><div className="fw-bold small">₹{Number(inspecting.suggested_rental_cost).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div></div></div>
                        )}
                        {(inspecting.rental_start_date || inspecting.rental_end_date) && (
                          <div className="col-12"><div className="p-2 bg-light rounded-3"><label className="text-muted small fw-semibold text-uppercase d-block" style={{ fontSize: '0.6rem' }}>Rental Availability Period</label><div className="fw-bold small">{[inspecting.rental_start_date, inspecting.rental_end_date].filter(Boolean).join(' to ')}</div></div></div>
                        )}
                      </div>
                    </div>

                    {/* Condition & Alterations */}
                    <div className="bg-white p-3 rounded-4 border shadow-sm mb-4">
                      <h6 className="fw-bold text-uppercase small text-muted border-bottom pb-2 mb-3" style={{ fontSize: '0.7rem', letterSpacing: 0.5 }}>
                        <i className="bi bi-shield-check me-1 text-primary"></i>Condition & Alterations
                      </h6>
                      <div className="row g-2">
                        <div className="col-6 col-sm-4"><div className="p-2 bg-light rounded-3"><label className="text-muted small fw-semibold text-uppercase d-block" style={{ fontSize: '0.6rem' }}>Used Times</label><div className="fw-bold small">{inspecting.used_times || '0'}</div></div></div>
                        <div className="col-6 col-sm-4"><div className="p-2 bg-light rounded-3"><label className="text-muted small fw-semibold text-uppercase d-block" style={{ fontSize: '0.6rem' }}>Usage Label</label><div className="fw-bold small">{inspecting.usage_label || 'Times Used'}</div></div></div>
                        <div className="col-6 col-sm-4"><div className="p-2 bg-light rounded-3"><label className="text-muted small fw-semibold text-uppercase d-block" style={{ fontSize: '0.6rem' }}>Allow Alteration</label><div className="fw-bold small">{Number(inspecting.allow_alter_fitting) ? 'Yes' : 'No'}</div></div></div>
                        {inspecting.fitting_charge && parseFloat(inspecting.fitting_charge) > 0 && (
                          <div className="col-6 col-sm-4"><div className="p-2 bg-light rounded-3"><label className="text-muted small fw-semibold text-uppercase d-block" style={{ fontSize: '0.6rem' }}>Fitting Charge</label><div className="fw-bold small">₹{Number(inspecting.fitting_charge).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div></div></div>
                        )}
                        {(inspecting.description || inspecting.condition_description) && (
                          <div className="col-12"><div className="p-2 bg-light rounded-3"><label className="text-muted small fw-semibold text-uppercase d-block" style={{ fontSize: '0.6rem' }}>Condition Description</label><div className="fw-bold small">{inspecting.description || inspecting.condition_description}</div></div></div>
                        )}
                      </div>
                    </div>

                    {/* Dispatch Location */}
                    <div className="bg-white p-3 rounded-4 border shadow-sm mb-4">
                      <h6 className="fw-bold text-uppercase small text-muted border-bottom pb-2 mb-3" style={{ fontSize: '0.7rem', letterSpacing: 0.5 }}>
                        <i className="bi bi-geo-alt me-1 text-primary"></i>Dispatch Location
                      </h6>
                      <div className="row g-2">
                        {inspecting.dispatch_address && (
                          <div className="col-12"><div className="p-2 bg-light rounded-3"><label className="text-muted small fw-semibold text-uppercase d-block" style={{ fontSize: '0.6rem' }}>Address</label><div className="fw-bold small">{inspecting.dispatch_address}</div></div></div>
                        )}
                        <div className="col-6"><div className="p-2 bg-light rounded-3"><label className="text-muted small fw-semibold text-uppercase d-block" style={{ fontSize: '0.6rem' }}>City</label><div className="fw-bold small">{inspecting.dispatch_city || 'N/A'}</div></div></div>
                        <div className="col-6"><div className="p-2 bg-light rounded-3"><label className="text-muted small fw-semibold text-uppercase d-block" style={{ fontSize: '0.6rem' }}>State / Pincode</label><div className="fw-bold small">{inspecting.dispatch_state || 'N/A'} {inspecting.dispatch_pin_code ? `- ${inspecting.dispatch_pin_code}` : ''}</div></div></div>
                      </div>
                    </div>

                    {/* Custom Specifications / Attributes */}
                    {inspecting.specifications && (
                      <div className="bg-white p-3 rounded-4 border shadow-sm">
                        <h6 className="fw-bold text-uppercase small text-muted border-bottom pb-2 mb-3" style={{ fontSize: '0.7rem', letterSpacing: 0.5 }}>
                          <i className="bi bi-sliders me-1 text-primary"></i>Specifications & Attributes
                        </h6>
                        {renderSpecifications(inspecting.specifications)}
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <div className="modal-footer border-top p-3 px-4 bg-white">
                <div className="d-flex gap-3 w-100">
                  <button className="btn flex-grow-1 py-2.5 rounded-3 fw-bold" style={btnApprove} onClick={() => { setApproveModal({ id: inspecting.id, title: inspecting.title }); setInspecting(null); }}>
                    <i className="bi bi-check-lg me-1"></i>Approve Product
                  </button>
                  <button className="btn flex-grow-1 py-2.5 rounded-3 fw-bold" style={btnReject} onClick={() => { setRejectModal({ id: inspecting.id, title: inspecting.title, type: 'product' }); setRejectReason(''); setInspecting(null); }}>
                    <i className="bi bi-x-lg me-1"></i>Reject Product
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══ Edit Comparison Modal ══ */}
      {comp && (
        <div className="modal d-block" tabIndex={-1} style={{ background: 'rgba(0,0,0,0.5)', zIndex: 9999 }} onClick={() => setComparison(null)}>
          <div className="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable" onClick={(e) => e.stopPropagation()}>
            <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '1rem', overflow: 'hidden' }}>
              <div className="modal-header border-bottom p-4">
                <h5 className="modal-title fw-bold"><i className="bi bi-arrow-left-right me-2"></i>Side-by-Side Comparison</h5>
                <button type="button" className="btn-close" onClick={() => setComparison(null)}></button>
              </div>
              <div className="modal-body p-0">
                <div className="row g-0">
                  {/* Original */}
                  <div className="col-md-6 border-end p-4" style={{ background: 'rgba(248,250,252,0.5)' }}>
                    <div className="text-center mb-4"><span className="badge bg-secondary px-3 py-2 rounded-pill">ORIGINAL DATA</span></div>
                    <h5 className="fw-bold mb-3">{comp.original?.title}</h5>
                    {renderCompSection('General', [
                      { l: 'Title', v: comp.original?.title },
                      { l: 'Product Number', v: comp.original?.product_number || 'N/A' },
                      { l: 'Category', v: comp.original?.category },
                      { l: 'Sub Category', v: comp.original?.sub_category || 'N/A' },
                      { l: 'Product Type', v: comp.original?.product_type || 'N/A' },
                      { l: 'Listing', v: comp.original?.listing_type?.charAt(0).toUpperCase() + comp.original?.listing_type?.slice(1) || 'N/A' },
                      { l: 'Listing Type', v: comp.original?.listing_type_category || comp.original?.listing_category_name || comp.original?.listing_type_name || 'N/A' },
                    ])}
                    {renderCompSection('Specs', [
                      { l: 'Color', v: comp.original?.color || 'N/A' },
                      { l: 'Gender', v: comp.original?.gender || 'N/A' },
                      { l: 'Original Brand', v: comp.original?.orignal_brand || 'N/A' },
                      { l: 'Seller Brand', v: comp.original?.seller_brand || 'N/A' },
                      { l: 'Used Times', v: comp.original?.used_times ?? 'N/A' },
                      { l: 'Usage Label', v: comp.original?.usage_label || 'Times Used' },
                      { l: 'Allow Alteration', v: Number(comp.original?.allow_alter_fitting) ? 'Yes' : 'No' },
                    ])}
                    {comp.original?.specifications && (
                      <div className="mb-3">
                        <h6 className="fw-bold text-muted text-uppercase small border-bottom pb-1 mb-2">Attributes (Specifications)</h6>
                        {renderSpecifications(comp.original.specifications)}
                      </div>
                    )}
                    {renderCompSection('Pricing', [
                      { l: 'Original Price', v: '₹' + Number(comp.original?.original_price || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 }) },
                      {
                        l: comp.original?.listing_type === 'rent' ? 'Monthly Rental' : 'Sale Price',
                        v: '₹' + Number(comp.original?.listing_type === 'rent' ? (comp.original?.rental_cost || 0) : (comp.original?.price || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2 }) + (comp.original?.listing_type === 'rent' ? ' /day' : '')
                      },
                      comp.original?.listing_type === 'rent' && { l: 'Security Deposit', v: '₹' + Number(comp.original?.rental_deposit || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 }) },
                      comp.original?.suggested_sale_price && { l: 'Suggested Sale Price', v: '₹' + Number(comp.original.suggested_sale_price).toLocaleString('en-IN', { minimumFractionDigits: 2 }) },
                      comp.original?.suggested_rental_cost && { l: 'Suggested Rental Cost', v: '₹' + Number(comp.original.suggested_rental_cost).toLocaleString('en-IN', { minimumFractionDigits: 2 }) }
                    ].filter((item): item is { l: string; v: any } => !!item))}
                    {renderCompSection('Details', [
                      { l: 'Description', v: <div style={{ whiteSpace: 'pre-wrap', fontSize: '0.8rem' }}>{comp.original?.description || 'No description'}</div> },
                      // Gemini-F4_2026-11-28 START
                      { l: 'Inclusions', v: <div style={{ whiteSpace: 'pre-wrap', fontSize: '0.8rem' }}>{comp.original?.inclusions || 'Not specified'}</div> },
                      { l: 'Exclusions', v: <div style={{ whiteSpace: 'pre-wrap', fontSize: '0.8rem' }}>{comp.original?.exclusions || 'Not specified'}</div> },
                      { l: 'Any Defects / Declarations', v: <div style={{ whiteSpace: 'pre-wrap', fontSize: '0.8rem' }}>{comp.original?.defects_declarations || 'Not specified'}</div> },
                      // Gemini-F4_2026-11-28 END
                      { l: 'Condition Description', v: comp.original?.description || comp.original?.condition_description || 'N/A' },
                      { l: 'Has Bill', v: Number(comp.original?.has_bill) ? 'Yes' : 'No' },
                      { l: 'Dispatch Location', v: [comp.original?.dispatch_city, comp.original?.dispatch_state].filter(Boolean).join(', ') || 'N/A' },
                      comp.original?.fitting_charge && parseFloat(comp.original.fitting_charge) > 0 && { l: 'Fitting Charge', v: '₹' + Number(comp.original.fitting_charge).toLocaleString('en-IN', { minimumFractionDigits: 2 }) },
                      comp.original?.listing_type === 'rent' && (comp.original?.rental_start_date || comp.original?.rental_end_date) && {
                        l: 'Rental Period',
                        v: [comp.original.rental_start_date, comp.original.rental_end_date].filter(Boolean).join(' to ') || 'N/A'
                      }
                    ].filter((item): item is { l: string; v: any } => !!item))}
                    {(() => {
                      const origBill = comp.original?.bill_image;
                      const updated = JSON.parse(comp.request?.updated_data || '{}');
                      const updatedBill = updated?.bill_image;

                      const parseBillPaths = (data: any): string[] => {
                        if (!data) return [];
                        if (Array.isArray(data)) return data.filter(Boolean);
                        if (typeof data === 'string') {
                          if (data.startsWith('[')) {
                            try { return (JSON.parse(data) as string[]).filter(Boolean); } catch { return [data]; }
                          }
                          return [data];
                        }
                        return [];
                      };

                      const normalizeBill = (p: string) => (p || '').replace(/^uploads\/products\/(temp\/)?/, '').replace(/^\//, '').trim();
                      const isSameBill = (p1: string, p2: string) => p1 === p2 || (normalizeBill(p1) === normalizeBill(p2) && normalizeBill(p1) !== '');

                      const origPaths = parseBillPaths(origBill);
                      const isBillRemoved = Boolean(origPaths.length > 0 && updated?.has_bill !== undefined && Number(updated.has_bill) === 0);
                      const updatedPaths = isBillRemoved ? [] : (updatedBill !== undefined ? parseBillPaths(updatedBill) : origPaths);

                      if (!origBill && !Number(comp.original?.has_bill)) return null;

                      return (
                        <div className="mt-4">
                          <h6 className="fw-bold text-muted text-uppercase small border-bottom pb-1 mb-2">
                            <i className="bi bi-receipt me-1"></i>Original Bill Image(s)
                          </h6>
                          {origPaths.length > 0 ? (
                            renderBillThumbnails(
                              origPaths,
                              (path: string) => {
                                const isRetained = !isBillRemoved && updatedPaths.some(u => isSameBill(path, u));
                                if (isRetained) {
                                  return { badgeText: 'ORIGINAL', badgeBg: 'bg-secondary', borderColor: '#e2e8f0', opacity: 1 };
                                } else {
                                  return { badgeText: isBillRemoved ? 'DELETING' : 'REPLACED', badgeBg: 'bg-danger', borderColor: '#ef4444', opacity: 0.35 };
                                }
                              }
                            )
                          ) : (
                            <div className="text-muted small">No bill uploaded originally</div>
                          )}
                        </div>
                      );
                    })()}
                    <div className="mt-4">
                      <h6 className="fw-bold text-muted text-uppercase small border-bottom pb-1 mb-2">Original Images ({(comp.original_images || []).length})</h6>
                      <div className="row g-2">
                        {(comp.original_images || []).map((img: any, i: number) => {
                          const deletedImages = comp.deleted_images_ids || [];
                          const isDeleted = deletedImages.some((del: any) =>
                            (typeof del === 'object' && del.id === img.id) ||
                            (typeof del === 'object' && del.image_path === img.image_path) ||
                            del === img.id ||
                            del === String(img.id)
                          );
                          return (
                            <div className="col-4" key={i}>
                              {/*Namrata 15th Sep-Bug204 Start*/}
                              {/*
                              <div style={{ position: 'relative', height: 80, border: isDeleted ? '2px solid #ef4444' : '1px solid #e2e8f0', borderRadius: 8, overflow: 'hidden' }}>
                                <img src={resolveUrl(img.image_path)} className="w-100 h-100" style={{ objectFit: 'cover', opacity: isDeleted ? 0.25 : 1 }} alt="" />
                                {isDeleted && <span className="badge bg-danger position-absolute top-50 start-50 translate-middle" style={{ fontSize: '0.6rem' }}>DELETING</span>}
                              </div>
                              */}
                              <div onClick={() => window.open(resolveUrl(img.image_path), '_blank')} style={{ position: 'relative', height: 80, border: isDeleted ? '2px solid #ef4444' : '1px solid #e2e8f0', borderRadius: 8, overflow: 'hidden', cursor: 'pointer' }}>
                                <img src={resolveUrl(img.image_path)} className="w-100 h-100" style={{ objectFit: 'cover', opacity: isDeleted ? 0.25 : 1 }} alt="" />
                                {isDeleted && <span className="badge bg-danger position-absolute top-50 start-50 translate-middle" style={{ fontSize: '0.6rem' }}>DELETING</span>}
                                <div className="position-absolute bottom-0 start-0 end-0 bg-dark bg-opacity-60 text-white text-center py-1 small" style={{ fontSize: '0.6rem', backdropFilter: 'blur(2px)' }}>
                                  <i className="bi bi-eye me-1"></i>View Image
                                </div>
                              </div>
                              {/*Namrata 15th Sep-Bug204 End*/}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                  {/* Proposed Changes */}
                  <div className="col-md-6 p-4">
                    <div className="text-center mb-4"><span className="badge bg-success px-3 py-2 rounded-pill">PROPOSED CHANGES</span></div>
                    {(() => {
                      const updated = JSON.parse(comp.request?.updated_data || '{}');
                      const orig = comp.original || {};
                      const diff = (o: string, n: string) => String(o).trim() === String(n).trim() ? n : <><span className="text-danger" style={{ textDecoration: 'line-through', opacity: 0.6 }}>{o}</span> <i className="bi bi-arrow-right mx-1"></i> <mark style={{ background: 'rgba(16,185,129,0.2)', color: '#059669', padding: '0 4px', borderRadius: 4, border: '1px solid rgba(16,185,129,0.3)' }}>{n}</mark></>;
                      return (
                        <>
                          <h5 className="fw-bold mb-3">{diff(orig.title, updated.title)}</h5>
                          {renderCompSection('General', [
                            { l: 'Title', v: diff(orig.title, updated.title) },
                            { l: 'Product Number', v: diff(orig.product_number || 'N/A', updated.product_number || 'N/A') },
                            { l: 'Category', v: diff(orig.category || '', updated.category || '') },
                            { l: 'Sub Category', v: diff(orig.sub_category || 'N/A', updated.sub_category || 'N/A') },
                            { l: 'Product Type', v: diff(orig.product_type || 'N/A', updated.product_type || 'N/A') },
                            { l: 'Listing', v: diff(orig.listing_type?.charAt(0).toUpperCase() + orig.listing_type?.slice(1) || 'N/A', updated.listing_type?.charAt(0).toUpperCase() + updated.listing_type?.slice(1) || 'N/A') },
                            { l: 'Listing Type', v: diff(orig.listing_type_category || orig.listing_category_name || orig.listing_type_name || 'N/A', updated.listing_type_category || updated.listing_category_name || updated.listing_type_name || 'N/A') },
                          ])}
                          {renderCompSection('Specs', [
                            { l: 'Color', v: diff(orig.color || 'N/A', updated.color || 'N/A') },
                            { l: 'Gender', v: diff(orig.gender || 'N/A', updated.gender || 'N/A') },
                            { l: 'Original Brand', v: diff(orig.orignal_brand || 'N/A', updated.orignal_brand || 'N/A') },
                            { l: 'Seller Brand', v: diff(orig.seller_brand || 'N/A', updated.seller_brand || 'N/A') },
                            { l: 'Used Times', v: diff(String(orig.used_times ?? ''), String(updated.used_times ?? '')) },
                            { l: 'Usage Label', v: diff(orig.usage_label || 'Times Used', updated.usage_label || orig.usage_label || 'Times Used') },
                            { l: 'Allow Alteration', v: diff(Number(orig.allow_alter_fitting) ? 'Yes' : 'No', Number(updated.allow_alter_fitting) ? 'Yes' : 'No') },
                          ])}
                          {(orig.specifications || updated.specifications) && (
                            <div className="mb-3">
                              <h6 className="fw-bold text-muted text-uppercase small border-bottom pb-1 mb-2">Attributes (Specifications)</h6>
                              {renderDiffSpecifications(orig.specifications, updated.specifications)}
                            </div>
                          )}
                          {renderCompSection('Pricing', [
                            { l: 'Original Price', v: diff('₹' + Number(orig.original_price || 0), '₹' + Number(updated.original_price || 0)) },
                            {
                              l: updated.listing_type === 'rent' ? 'Monthly Rental' : 'Sale Price',
                              v: diff(
                                '₹' + Number(orig.listing_type === 'rent' ? (orig.rental_cost || 0) : (orig.price || 0)) + (orig.listing_type === 'rent' ? ' /day' : ''),
                                '₹' + Number(updated.listing_type === 'rent' ? (updated.rental_cost || 0) : (updated.price || 0)) + (updated.listing_type === 'rent' ? ' /day' : '')
                              )
                            },
                            updated.listing_type === 'rent' && { l: 'Security Deposit', v: diff('₹' + Number(orig.rental_deposit || 0), '₹' + Number(updated.rental_deposit || 0)) },
                            (orig.suggested_sale_price || updated.suggested_sale_price) && { l: 'Suggested Sale Price', v: diff('₹' + Number(orig.suggested_sale_price || 0), '₹' + Number(updated.suggested_sale_price || 0)) },
                            (orig.suggested_rental_cost || updated.suggested_rental_cost) && { l: 'Suggested Rental Cost', v: diff('₹' + Number(orig.suggested_rental_cost || 0), '₹' + Number(updated.suggested_rental_cost || 0)) }
                          ].filter((item): item is { l: string; v: any } => !!item))}
                          {renderCompSection('Details', [
                            { l: 'Description', v: <div style={{ whiteSpace: 'pre-wrap', fontSize: '0.8rem' }}>{diff(orig.description || 'No description', updated.description || 'No description')}</div> },
                            // Gemini-F4_2026-11-28 START
                            { l: 'Inclusions', v: <div style={{ whiteSpace: 'pre-wrap', fontSize: '0.8rem' }}>{diff(orig.inclusions || 'Not specified', updated.inclusions || 'Not specified')}</div> },
                            { l: 'Exclusions', v: <div style={{ whiteSpace: 'pre-wrap', fontSize: '0.8rem' }}>{diff(orig.exclusions || 'Not specified', updated.exclusions || 'Not specified')}</div> },
                            { l: 'Any Defects / Declarations', v: <div style={{ whiteSpace: 'pre-wrap', fontSize: '0.8rem' }}>{diff(orig.defects_declarations || 'Not specified', updated.defects_declarations || 'Not specified')}</div> },
                            // Gemini-F4_2026-11-28 END
                            { l: 'Condition Description', v: diff(orig.description || orig.condition_description || 'N/A', updated.description || updated.condition_description || 'N/A') },
                            { l: 'Has Bill', v: diff(Number(orig.has_bill) ? 'Yes' : 'No', Number(updated.has_bill) ? 'Yes' : 'No') },
                            { l: 'Dispatch Location', v: diff([orig.dispatch_city, orig.dispatch_state].filter(Boolean).join(', ') || 'N/A', [updated.dispatch_city, updated.dispatch_state].filter(Boolean).join(', ') || 'N/A') },
                            (orig.fitting_charge || updated.fitting_charge) && parseFloat(orig.fitting_charge || '0') > 0 || parseFloat(updated.fitting_charge || '0') > 0 ? { l: 'Fitting Charge', v: diff('₹' + Number(orig.fitting_charge || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 }), '₹' + Number(updated.fitting_charge || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })) } : null,
                            (orig.listing_type === 'rent' || updated.listing_type === 'rent') && (orig.rental_start_date || orig.rental_end_date || updated.rental_start_date || updated.rental_end_date) && {
                              l: 'Rental Period',
                              v: diff([orig.rental_start_date, orig.rental_end_date].filter(Boolean).join(' to ') || 'N/A', [updated.rental_start_date, updated.rental_end_date].filter(Boolean).join(' to ') || 'N/A')
                            }
                          ].filter((item): item is { l: string; v: any } => !!item))}
                          {(() => {
                            const origBill = comp.original?.bill_image;
                            const updatedBill = updated?.bill_image;

                            const parseBillPaths = (data: any): string[] => {
                              if (!data) return [];
                              if (Array.isArray(data)) return data.filter(Boolean);
                              if (typeof data === 'string') {
                                if (data.startsWith('[')) {
                                  try { return (JSON.parse(data) as string[]).filter(Boolean); } catch { return [data]; }
                                }
                                return [data];
                              }
                              return [];
                            };

                            const normalizeBill = (p: string) => (p || '').replace(/^uploads\/products\/(temp\/)?/, '').replace(/^\//, '').trim();
                            const isSameBill = (p1: string, p2: string) => p1 === p2 || (normalizeBill(p1) === normalizeBill(p2) && normalizeBill(p1) !== '');

                            const origPaths = parseBillPaths(origBill);
                            const isBillRemoved = Boolean(origPaths.length > 0 && updated?.has_bill !== undefined && Number(updated.has_bill) === 0);
                            const updatedPaths = isBillRemoved ? [] : (updatedBill !== undefined ? parseBillPaths(updatedBill) : origPaths);

                            const hasBillChanged = origPaths.length !== updatedPaths.length ||
                              origPaths.some(op => !updatedPaths.some(up => isSameBill(op, up))) ||
                              updatedPaths.some(up => !origPaths.some(op => isSameBill(op, up)));

                            // Only render proposed bill section if the bill image was changed or removed in this edit
                            if (!hasBillChanged && !isBillRemoved) return null;

                            return (
                              <div className="mt-4">
                                <h6 className="fw-bold text-success text-uppercase small border-bottom border-success pb-1 mb-2">
                                  <i className="bi bi-receipt me-1"></i>Proposed Bill Image(s)
                                </h6>
                                {updatedPaths.length > 0 ? (
                                  renderBillThumbnails(
                                    updatedPaths,
                                    (path: string) => {
                                      const isNew = !origPaths.some(op => isSameBill(path, op));
                                      if (isNew) {
                                        return { badgeText: 'NEW BILL', badgeBg: 'bg-success', borderColor: '#10b981', opacity: 1 };
                                      } else {
                                        return { badgeText: 'RETAINED', badgeBg: 'bg-secondary', borderColor: '#e2e8f0', opacity: 1 };
                                      }
                                    }
                                  )
                                ) : isBillRemoved ? (
                                  <div className="badge bg-danger p-2">Bill status changed to No Bill</div>
                                ) : null}
                              </div>
                            );
                          })()}
                          {/* New images */}
                          {(() => {
                            const tempImages = comp.temp_images || [];
                            if (tempImages.length === 0) return null;
                            return (
                              <div className="mt-4">
                                <h6 className="fw-bold text-muted text-uppercase small border-bottom pb-1 mb-2">Newly Added Images ({tempImages.length})</h6>
                                <div className="row g-2">
                                  {tempImages.map((path: string, i: number) => (
                                    <div className="col-4" key={i}>
                                      {/*Namrata 15th Sep-Bug204 Start*/}
                                      {/*
                                      <div style={{ position: 'relative', height: 80, border: '2px solid #10b981', borderRadius: 8, overflow: 'hidden' }}>
                                        <img src={resolveUrl(path)} className="w-100 h-100" style={{ objectFit: 'cover' }} alt="" />
                                        <span className="badge bg-success position-absolute top-0 end-0 m-1" style={{ fontSize: '0.5rem' }}>NEW</span>
                                      </div>
                                      */}
                                      <div onClick={() => window.open(resolveUrl(path), '_blank')} style={{ position: 'relative', height: 80, border: '2px solid #10b981', borderRadius: 8, overflow: 'hidden', cursor: 'pointer' }}>
                                        <img src={resolveUrl(path)} className="w-100 h-100" style={{ objectFit: 'cover' }} alt="" />
                                        <span className="badge bg-success position-absolute top-0 end-0 m-1" style={{ fontSize: '0.5rem' }}>NEW</span>
                                        <div className="position-absolute bottom-0 start-0 end-0 bg-dark bg-opacity-60 text-white text-center py-1 small" style={{ fontSize: '0.6rem', backdropFilter: 'blur(2px)' }}>
                                          <i className="bi bi-eye me-1"></i>View Image
                                        </div>
                                      </div>
                                      {/*Namrata 15th Sep-Bug204 End*/}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            );
                          })()}
                          {/* Final Image State */}
                          {(() => {
                            const tempImages = comp.temp_images || [];
                            const deletedImages = comp.deleted_images_ids || [];
                            const hasImageChanges = tempImages.length > 0 || deletedImages.length > 0;
                            if (!hasImageChanges) return null;

                            const finalImages = (comp.original_images || []).filter((img: any) => {
                              // Check if image is deleted by ID or by image path (new format)
                              return !deletedImages.some((del: any) =>
                                (typeof del === 'object' && del.id === img.id) ||
                                (typeof del === 'object' && del.image_path === img.image_path) ||
                                del === img.id ||
                                del === String(img.id)
                              );
                            }).map((img: any) => img.image_path);

                            const allFinalImages = [...finalImages, ...tempImages];

                            return (
                              <div className="mt-4" style={{ background: 'rgba(16,185,129,0.05)', padding: '12px', borderRadius: 8, border: '1px solid rgba(16,185,129,0.2)' }}>
                                <h6 className="fw-bold text-success text-uppercase small border-bottom border-success pb-1 mb-2">Final Image State After Approval ({allFinalImages.length})</h6>
                                <div className="row g-2">
                                  {allFinalImages.map((path: string, i: number) => (
                                    <div className="col-4" key={i}>
                                      {/*Namrata 15th Sep-Bug204 Start*/}
                                      {/*
                                      <div style={{ position: 'relative', height: 80, border: '2px solid #059669', borderRadius: 8, overflow: 'hidden' }}>
                                        <img src={resolveUrl(path)} className="w-100 h-100" style={{ objectFit: 'cover' }} alt="" />
                                      </div>
                                      */}
                                      <div onClick={() => window.open(resolveUrl(path), '_blank')} style={{ position: 'relative', height: 80, border: '2px solid #059669', borderRadius: 8, overflow: 'hidden', cursor: 'pointer' }}>
                                        <img src={resolveUrl(path)} className="w-100 h-100" style={{ objectFit: 'cover' }} alt="" />
                                        <div className="position-absolute bottom-0 start-0 end-0 bg-dark bg-opacity-60 text-white text-center py-1 small" style={{ fontSize: '0.6rem', backdropFilter: 'blur(2px)' }}>
                                          <i className="bi bi-eye me-1"></i>View Image
                                        </div>
                                      </div>
                                      {/*Namrata 15th Sep-Bug204 End*/}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            );
                          })()}
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>
              <div className="modal-footer border-top p-4 d-flex justify-content-between">
                <button className="btn btn-outline-secondary px-4 fw-bold" onClick={() => setComparison(null)}>Close</button>
                <div className="d-flex gap-2">
                  <button className="btn px-4 fw-bold" style={btnReject} onClick={() => { setRejectModal({ id: comp.request.id, title: 'Edit Request', type: 'edit_request' }); setRejectReason(''); setComparison(null); }}>Reject Changes</button>
                  <button className="btn px-4 fw-bold" style={btnApprove} onClick={() => approveEdit(comp.request.id)}>Approve & Merge Changes</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* ══ Admin Edit Diff Modal ══ */}
      {adminEditDiff && (() => {
        const prev = adminEditDiff.previous_data ? (() => { try { return JSON.parse(adminEditDiff.previous_data!); } catch { return {}; } })() : {};
        const curr = adminEditDiff as any;
        const editorRole =
          adminEditDiff.pending_reason === 'admin_edit' ? 'Admin' :
            adminEditDiff.pending_reason === 'both_edit' ? 'Both User' :
              adminEditDiff.pending_reason === 'seller_edit' ? 'Seller' : 'User';

        const fields: Array<{ label: string; prevKey: string; currKey: string; format?: (v: any) => string }> = [
          { label: 'Title', prevKey: 'title', currKey: 'title' },
          { label: 'Listing', prevKey: 'listing_type', currKey: 'listing_type' },
          { label: 'Listing Type', prevKey: 'listing_type_category', currKey: 'listing_type_category' },
          { label: 'Product Type', prevKey: 'product_type', currKey: 'product_type' },
          { label: 'Category', prevKey: 'category', currKey: 'category' },
          { label: 'Sub-Category', prevKey: 'sub_category', currKey: 'sub_category' },
          { label: 'Color', prevKey: 'color', currKey: 'color' },
          { label: 'Gender', prevKey: 'gender', currKey: 'gender' },
          { label: 'Times Used', prevKey: 'used_times', currKey: 'used_times' },
          { label: 'Original Price', prevKey: 'original_price', currKey: 'original_price', format: (v) => v ? `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—' },
          { label: 'Sale Price', prevKey: 'price', currKey: 'price', format: (v) => v ? `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—' },
          { label: 'Rental Cost/day', prevKey: 'rental_cost', currKey: 'rental_cost', format: (v) => v ? `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—' },
          { label: 'Rental Deposit', prevKey: 'rental_deposit', currKey: 'rental_deposit', format: (v) => v ? `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—' },
          { label: 'Description', prevKey: 'description', currKey: 'description' },
          { label: 'Dispatch Address', prevKey: 'dispatch_address', currKey: 'dispatch_address' },
          { label: 'City', prevKey: 'dispatch_city', currKey: 'dispatch_city' },
          { label: 'State', prevKey: 'dispatch_state', currKey: 'dispatch_state' },
          { label: 'Pin Code', prevKey: 'dispatch_pin_code', currKey: 'dispatch_pin_code' },
        ];
        const changedFields = fields.filter(f => {
          const p = prev[f.prevKey] ?? '';
          const c = curr[f.currKey] ?? '';
          return String(p).trim() !== String(c).trim();
        });
        const fmt = (f: typeof fields[0], val: any) => f.format ? f.format(val) : (val ?? '—');

        // Image comparison
        const prevImages: string[] = Array.isArray(prev._images) ? prev._images : [];
        const currImages: string[] = Array.isArray(adminEditDiff.images)
          ? adminEditDiff.images.map((img: any) => img.image_path ?? img)
          : [];
        const hasImageChanges = adminEditDiff.previous_data != null && (
          prevImages.length !== currImages.length ||
          prevImages.some((p, i) => p !== currImages[i])
        );

        return (
          <div className="modal d-block" tabIndex={-1} style={{ background: 'rgba(0,0,0,0.5)', zIndex: 9999 }} onClick={() => setAdminEditDiff(null)}>
            <div className="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable" onClick={(e) => e.stopPropagation()}>
              <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '1rem', overflow: 'hidden' }}>
                <div className="modal-header border-bottom p-4">
                  <h5 className="modal-title fw-bold"><i className="bi bi-arrow-left-right me-2"></i>Side-by-Side Comparison</h5>
                  <button type="button" className="btn-close" onClick={() => setAdminEditDiff(null)}></button>
                </div>
                <div className="modal-body p-0">
                  <div className="row g-0">
                    {/* Original */}
                    <div className="col-md-6 border-end p-4" style={{ background: 'rgba(248,250,252,0.5)' }}>
                      <div className="text-center mb-4"><span className="badge bg-secondary px-3 py-2 rounded-pill">ORIGINAL DATA</span></div>
                      <h5 className="fw-bold mb-3">{prev.title || adminEditDiff.title}</h5>
                      {renderCompSection('General', [
                        { l: 'Title', v: prev.title || adminEditDiff.title },
                        { l: 'Category', v: prev.category || adminEditDiff.category },
                        { l: 'Listing', v: prev.listing_type || adminEditDiff.listing_type },
                        { l: 'Listing Type', v: prev.listing_type_category || adminEditDiff.listing_type_category || 'N/A' },
                      ])}
                      {renderCompSection('Specs', [
                        { l: 'Color', v: prev.color || 'N/A' },
                        { l: 'Size', v: prev.size || 'N/A' },
                        { l: 'Gender', v: prev.gender || 'N/A' },
                        { l: 'Used Times', v: prev.used_times ?? 'N/A' },
                      ])}
                      {renderCompSection('Pricing', [
                        { l: 'Original Price', v: '₹' + Number(prev.original_price || adminEditDiff.original_price || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 }) },
                        {
                          l: prev.listing_type === 'rent' ? 'Monthly Rental' : 'Sale Price',
                          v: '₹' + Number(prev.listing_type === 'rent' ? (prev.rental_cost || 0) : (prev.price || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2 }) + (prev.listing_type === 'rent' ? ' /day' : '')
                        },
                        prev.listing_type === 'rent' && { l: 'Security Deposit', v: '₹' + Number(prev.rental_deposit || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 }) }
                      ].filter((item): item is { l: string; v: any } => !!item))}
                      {renderCompSection('Details', [
                        { l: 'Description', v: <div style={{ whiteSpace: 'pre-wrap', fontSize: '0.8rem' }}>{prev.description || adminEditDiff.description || 'No description'}</div> },
                        { l: 'Has Bill', v: Number(prev.has_bill || adminEditDiff.has_bill) ? 'Yes' : 'No' }
                      ])}
                      <div className="mt-4">
                        <h6 className="fw-bold text-muted text-uppercase small border-bottom pb-1 mb-2">Original Images ({prevImages.length})</h6>
                        <div className="row g-2">
                          {prevImages.map((img: any, i: number) => (
                            <div className="col-4" key={i}>
                              {/*Namrata 15th Sep-Bug204 Start*/}
                              {/*
                              <img src={resolveUrl(img)} className="w-100 rounded border" style={{ height: 80, objectFit: 'cover' }} alt="" />
                              */}
                              <div onClick={() => window.open(resolveUrl(img), '_blank')} style={{ position: 'relative', height: 80, borderRadius: 8, overflow: 'hidden', cursor: 'pointer', border: '1px solid #e2e8f0' }}>
                                <img src={resolveUrl(img)} className="w-100 h-100" style={{ objectFit: 'cover' }} alt="" />
                                <div className="position-absolute bottom-0 start-0 end-0 bg-dark bg-opacity-60 text-white text-center py-1 small" style={{ fontSize: '0.6rem', backdropFilter: 'blur(2px)' }}>
                                  <i className="bi bi-eye me-1"></i>View Image
                                </div>
                              </div>
                              {/*Namrata 15th Sep-Bug204 End*/}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                    {/* Proposed Changes */}
                    <div className="col-md-6 p-4">
                      <div className="text-center mb-4"><span className="badge bg-success px-3 py-2 rounded-pill">PROPOSED CHANGES ({editorRole})</span></div>
                      {(() => {
                        const diff = (o: string, n: string) => String(o).trim() === String(n).trim() ? n : <><span className="text-danger" style={{ textDecoration: 'line-through', opacity: 0.6 }}>{o}</span> <i className="bi bi-arrow-right mx-1"></i> <mark style={{ background: 'rgba(16,185,129,0.2)', color: '#059669', padding: '0 4px', borderRadius: 4, border: '1px solid rgba(16,185,129,0.3)' }}>{n}</mark></>;
                        return (
                          <>
                            <h5 className="fw-bold mb-3">{diff(prev.title || '', curr.title || '')}</h5>
                            {renderCompSection('General', [
                              { l: 'Title', v: diff(prev.title || '', curr.title || '') },
                              { l: 'Category', v: diff(prev.category || '', curr.category || '') },
                              { l: 'Listing', v: diff(prev.listing_type || '', curr.listing_type || '') },
                              { l: 'Listing Type', v: diff(prev.listing_type_category || '', curr.listing_type_category || '') },
                            ])}
                            {renderCompSection('Specs', [
                              { l: 'Color', v: diff(prev.color || '', curr.color || '') },
                              { l: 'Size', v: diff(prev.size || '', curr.size || '') },
                              { l: 'Gender', v: diff(prev.gender || '', curr.gender || '') },
                              { l: 'Used Times', v: diff(prev.used_times || '', curr.used_times || '') },
                            ])}
                            {renderCompSection('Pricing', [
                              { l: 'Original Price', v: diff(prev.original_price || '', curr.original_price || '') },
                              {
                                l: curr.listing_type === 'rent' ? 'Monthly Rental' : 'Sale Price',
                                v: diff(curr.listing_type === 'rent' ? (prev.rental_cost || '') : (prev.price || ''), curr.listing_type === 'rent' ? (curr.rental_cost || '') : (curr.price || ''))
                              },
                              curr.listing_type === 'rent' && { l: 'Security Deposit', v: diff(prev.rental_deposit || '', curr.rental_deposit || '') }
                            ].filter((item): item is { l: string; v: any } => !!item))}
                            {renderCompSection('Details', [
                              { l: 'Description', v: diff(prev.description || '', curr.description || '') },
                              { l: 'Has Bill', v: diff(prev.has_bill ? 'Yes' : 'No', curr.has_bill ? 'Yes' : 'No') }
                            ])}
                          </>
                        );
                      })()}
                      {/* New images */}
                      {hasImageChanges && (
                        <div className="mt-4">
                          <h6 className="fw-bold text-muted text-uppercase small border-bottom pb-1 mb-2">Updated Images ({currImages.length})</h6>
                          <div className="row g-2">
                            {currImages.map((img: any, i: number) => (
                              <div className="col-4" key={i}>
                              {/*Namrata 15th Sep-Bug204 Start*/}
                              {/*
                                <img src={resolveUrl(img)} className="w-100 rounded border" style={{ height: 80, objectFit: 'cover' }} alt="" />
                              */}
                              <div onClick={() => window.open(resolveUrl(img), '_blank')} style={{ position: 'relative', height: 80, borderRadius: 8, overflow: 'hidden', cursor: 'pointer', border: '1px solid #e2e8f0' }}>
                                <img src={resolveUrl(img)} className="w-100 h-100" style={{ objectFit: 'cover' }} alt="" />
                                <div className="position-absolute bottom-0 start-0 end-0 bg-dark bg-opacity-60 text-white text-center py-1 small" style={{ fontSize: '0.6rem', backdropFilter: 'blur(2px)' }}>
                                  <i className="bi bi-eye me-1"></i>View Image
                                </div>
                              </div>
                              {/*Namrata 15th Sep-Bug204 End*/}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <div className="modal-footer border-top p-4 d-flex justify-content-between">
                  <button className="btn btn-outline-secondary px-4 fw-bold" onClick={() => setAdminEditDiff(null)}>Close</button>
                  <div className="d-flex gap-2">
                    <button className="btn px-4 fw-bold" style={btnReject} onClick={() => { setRejectModal({ id: adminEditDiff.id, title: adminEditDiff.title, type: 'admin_edit' }); setRejectReason(''); setAdminEditDiff(null); }}>
                      <i className="bi bi-x-lg me-1"></i>Reject Changes
                    </button>
                    <button className="btn px-4 fw-bold" style={btnApprove} onClick={() => { setApproveModal({ id: adminEditDiff.id, title: adminEditDiff.title }); setAdminEditDiff(null); }}>
                      <i className="bi bi-check-lg me-1"></i>Approve Changes
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </DashboardLayout>
  );
}
