'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { api } from '@/lib/api';

interface Product {
  id: number; title: string; listing_type: string; original_price: string;
  selling_price?: string; rental_cost?: string; seller_name: string;
  seller_rating_avg?: string; image?: string; status: string;
  is_featured?: number | string;
  // Gemini-F7_2026-12-25
  display_tier?: 'top_pick' | 'premium' | 'choosen' | null;
}

interface BrowseData {
  products: Product[];
  categories: Array<{ id: number; name: string }>;
  pagination: { page: number; total: number; total_pages: number };
  // Gemini-F1_2026-11-28 START
  filter_options?: {
    locations?: {
      states: string[];
      state_cities: Record<string, string[]>;
    };
  };
  // Gemini-F1_2026-11-28 END
}

const inputStyle: React.CSSProperties = { background: '#f8f9fa', border: '1px solid #e7eaf3', borderRadius: '0.5rem', padding: '0.6rem 1rem', fontSize: '0.875rem' };
const btnGold: React.CSSProperties = { background: '#ffc63a', color: '#212529', fontWeight: 600, border: 'none', borderRadius: '0.5rem', padding: '0.6rem 1.5rem' };

export default function BrowseClient() {
  const [data, setData] = useState<BrowseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [listingType, setListingType] = useState('');
  // Gemini-F1_2026-11-28 START
  const [selectedState, setSelectedState] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  // Gemini-F1_2026-11-28 END
  const [page, setPage] = useState(1);

  // Gemini-F1_2026-11-28 START
  // const load = (p = 1) => {
  //   setLoading(true);
  //   const params = new URLSearchParams();
  //   params.set('page', String(p));
  //   if (search) params.set('search', search);
  //   if (listingType) params.set('listing_type', listingType);
  //
  //   api.get<BrowseData>(`/buyer/browse?${params}`).then((r) => {
  //     if (r.success && r.data) setData(r.data);
  //     setLoading(false);
  //   });
  // };
  const load = (p = 1, overrides?: { search?: string; listingType?: string; state?: string; city?: string }) => {
    setLoading(true);
    const sVal = overrides?.search ?? search;
    const ltVal = overrides?.listingType ?? listingType;
    const stVal = overrides?.state ?? selectedState;
    const ctVal = overrides?.city ?? selectedCity;
    const params = new URLSearchParams();
    params.set('page', String(p));
    if (sVal) params.set('search', sVal);
    if (ltVal) params.set('deal_type', ltVal);
    if (stVal) params.set('state', stVal);
    if (ctVal) params.set('city', ctVal);

    api.get<BrowseData>(`/buyer/browse?${params}`).then((r) => {
      if (r.success && r.data) setData(r.data);
      setLoading(false);
    });
  };
  // Gemini-F1_2026-11-28 END

  useEffect(() => { load(page); }, [page]);

  const handleSearch = (e: React.FormEvent) => { e.preventDefault(); setPage(1); load(1); };

  const toggleFeatured = async (productId: number) => {
    const res = await api.post<{ is_featured: number }>(`/superadmin/toggle-featured/${productId}`);
    if (res.success && data) {
      setData({
        ...data,
        products: data.products.map((p) =>
          p.id === productId ? { ...p, is_featured: res.data?.is_featured ?? (Number(p.is_featured) ? 0 : 1) } : p
        ),
      });
    }
  };

  return (
    <DashboardLayout requiredRoles={['super_admin']}>
      <div className="container-fluid">
        {/* Header */}
        <div className="mb-4">
          <h1 style={{ fontSize: '1.5rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 10, marginBottom: '0.5rem' }}>
            <i className="bi bi-shop-window" style={{ color: '#ffc63a' }}></i> Browse Marketplace
          </h1>
          <p className="text-muted small">View all approved products listed by sellers on the platform.</p>
        </div>

        {/* Search & Filters */}
        <div className="card border-0 mb-4" style={{ borderRadius: '0.75rem', padding: '1.25rem 1.5rem', background: '#fff', boxShadow: '0 4px 12px rgba(0,0,0,0.05)' }}>
          {/* Gemini-F1_2026-11-28 START */}
          {/*
          <form onSubmit={handleSearch} className="row g-3 align-items-end">
            <div className="col-md-5">
              <div className="input-group">
                <span className="input-group-text" style={{ background: '#f8f9fa', border: '1px solid #e7eaf3', borderRight: 0, color: '#999' }}><i className="bi bi-search"></i></span>
                <input className="form-control shadow-none" style={{ ...inputStyle, borderLeft: 0, borderRadius: '0 0.5rem 0.5rem 0' }} placeholder="Search products..." value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
            </div>
            <div className="col-md-3">
              <select className="form-select shadow-none" style={inputStyle} value={listingType} onChange={(e) => setListingType(e.target.value)}>
                <option value="">All Types</option>
                <option value="sell">Buy</option>
                <option value="rent">Rent</option>
              </select>
            </div>
            <div className="col-md-2">
              <button type="submit" className="btn w-100 sa-filter-btn" style={btnGold}><i className="bi bi-search me-1"></i> Search</button>
            </div>
            <div className="col-md-2">
              <button type="button" className="btn w-100 sa-filter-reset-btn" onClick={() => { setSearch(''); setListingType(''); setPage(1); setTimeout(() => load(1), 0); }}
                style={{ background: '#fff', color: '#677788', fontWeight: 600, borderRadius: '0.5rem', border: '1px solid #e7eaf3', padding: '0.6rem 1rem' }}>
                Reset
              </button>
            </div>
          </form>
          */}
          {(() => {
            const locMaster = data?.filter_options?.locations;
            const stateList = locMaster?.states || [];
            const matchedState = stateList.find((s) => s.toLowerCase() === selectedState.trim().toLowerCase());
            const cityList = matchedState
              ? (locMaster?.state_cities?.[matchedState] || [])
              : Array.from(new Set(Object.values(locMaster?.state_cities || {}).flat())).sort((a, b) => a.localeCompare(b));
            return (
              <form onSubmit={handleSearch} className="row g-3 align-items-end">
                <div className="col-md-2">
                  {/* Gemini-B7_2026-12-25 START */}
                  {/* OLD CODE — retained for reference:
                  <label className="form-label small fw-bold text-muted mb-1">Sell &amp; Rent</label>
                  <select className="form-select shadow-none" style={inputStyle} value={listingType} onChange={(e) => setListingType(e.target.value)}>
                    <option value="">All (Sell &amp; Rent)</option>
                    <option value="sell">Sell</option>
                    <option value="rent">Rent</option>
                  </select>
                  */}
                  <label className="form-label small fw-bold text-muted mb-1">Buy &amp; Rent</label>
                  <select className="form-select shadow-none" style={inputStyle} value={listingType} onChange={(e) => setListingType(e.target.value)}>
                    <option value="">All (Buy &amp; Rent)</option>
                    <option value="sell">Buy</option>
                    <option value="rent">Rent</option>
                  </select>
                  {/* Gemini-B7_2026-12-25 END */}
                </div>
                <div className="col-md-3">
                  <label className="form-label small fw-bold text-muted mb-1">State</label>
                  <input
                    list="sa-browse-states"
                    className="form-control shadow-none"
                    style={inputStyle}
                    placeholder="Search state..."
                    value={selectedState}
                    onChange={(e) => {
                      setSelectedState(e.target.value);
                      setSelectedCity('');
                    }}
                  />
                  <datalist id="sa-browse-states">
                    {stateList.map((st) => <option key={st} value={st} />)}
                  </datalist>
                </div>
                <div className="col-md-3">
                  <label className="form-label small fw-bold text-muted mb-1">City</label>
                  <input
                    list="sa-browse-cities"
                    className="form-control shadow-none"
                    style={inputStyle}
                    placeholder="Search city..."
                    value={selectedCity}
                    onChange={(e) => setSelectedCity(e.target.value)}
                  />
                  <datalist id="sa-browse-cities">
                    {cityList.slice(0, 300).map((ct) => <option key={ct} value={ct} />)}
                  </datalist>
                </div>
                <div className="col-md-2">
                  <label className="form-label small fw-bold text-muted mb-1">Search</label>
                  <input className="form-control shadow-none" style={inputStyle} placeholder="Search products..." value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
                <div className="col-md-1">
                  <button type="submit" className="btn w-100 sa-filter-btn" style={btnGold}><i className="bi bi-search"></i></button>
                </div>
                <div className="col-md-1">
                  <button
                    type="button"
                    className="btn w-100 sa-filter-reset-btn"
                    onClick={() => {
                      setSearch('');
                      setListingType('');
                      setSelectedState('');
                      setSelectedCity('');
                      setPage(1);
                      load(1, { search: '', listingType: '', state: '', city: '' });
                    }}
                    style={{ background: '#fff', color: '#677788', fontWeight: 600, borderRadius: '0.5rem', border: '1px solid #e7eaf3', padding: '0.6rem 0.5rem' }}
                  >
                    Reset
                  </button>
                </div>
              </form>
            );
          })()}
          {/* Gemini-F1_2026-11-28 END */}
        </div>

        {/* Products Grid */}
        {loading ? (
          <div className="text-center py-5"><div className="spinner-border" style={{ color: '#ffc63a' }}></div></div>
        ) : (
          <>
            <div className="row">
              {data?.products && data.products.length > 0 ? data.products.map((p) => (
                <div key={p.id} className="col-md-6 col-lg-4 col-xl-3 mb-4">
                  <div className="card h-100 border-0" style={{ borderRadius: 16, boxShadow: '0 4px 15px rgba(0,0,0,0.08)', overflow: 'hidden', transition: 'transform 0.3s' }}
                    onMouseEnter={(e) => e.currentTarget.style.transform = 'translateY(-5px)'}
                    onMouseLeave={(e) => e.currentTarget.style.transform = 'translateY(0)'}>
                    {/* Image */}
                    <div style={{ height: 200, background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
                      {p.image ? (
                        <img src={`http://localhost:8080/${p.image}`} alt={p.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        <i className="bi bi-image" style={{ fontSize: '3rem', color: '#cbd5e1' }}></i>
                      )}
                      <span style={{ position: 'absolute', top: 10, right: 10, padding: '4px 12px', borderRadius: 20, fontSize: '0.7rem', fontWeight: 600, color: '#fff', background: p.listing_type === 'rent' ? '#0dcaf0' : '#ffc63a' }}>
                        {p.listing_type === 'rent' ? 'RENT' : 'BUY'}
                      </span>
                      <button
                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleFeatured(p.id); }}
                        title={Number(p.is_featured) ? 'Remove from Featured' : 'Mark as Featured'}
                        style={{
                          position: 'absolute', top: 10, left: 10, width: 36, height: 36,
                          borderRadius: '50%', border: 'none', cursor: 'pointer',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          background: Number(p.is_featured) ? '#ffc63a' : 'rgba(255,255,255,0.9)',
                          color: Number(p.is_featured) ? '#000' : '#999',
                          boxShadow: '0 2px 8px rgba(0,0,0,0.15)', fontSize: '1rem',
                          transition: 'all 0.2s',
                        }}
                      >
                        <i className={`bi bi-star${Number(p.is_featured) ? '-fill' : ''}`}></i>
                      </button>
                    </div>

                    {/* Body */}
                    <div className="card-body" style={{ padding: '1.25rem' }}>
                      <h6 className="fw-bold mb-1 text-truncate">{p.title}</h6>
                      <p className="text-muted small mb-2">by {p.seller_name}</p>
                      {p.seller_rating_avg && Number(p.seller_rating_avg) > 0 && (
                        <div className="mb-2" style={{ fontSize: '0.75rem' }}>
                          {[1, 2, 3, 4, 5].map(i => <i key={i} className={`bi bi-star${i <= Math.round(Number(p.seller_rating_avg)) ? '-fill' : ''}`} style={{ color: i <= Math.round(Number(p.seller_rating_avg)) ? '#f59e0b' : '#cbd5e1' }}></i>)}
                        </div>
                      )}
                      <div className="d-flex justify-content-between align-items-center">
                        <span className="fw-bold" style={{ color: '#ffc63a', fontSize: '1.1rem' }}>
                          ₹{Number(p.selling_price || p.rental_cost || p.original_price || 0).toLocaleString()}
                        </span>
                        {p.listing_type === 'rent' && <small className="text-muted">/day</small>}
                      </div>
                    </div>

                    {/* Footer */}
                    <div style={{ padding: '0 1.25rem 1.25rem' }}>
                      <Link href={`/superadmin/browse/${p.id}`} className="btn w-100 sa-filter-btn" style={{ ...btnGold, padding: '0.5rem', fontSize: '0.85rem' }}>
                        <i className="bi bi-eye me-1"></i> View Details
                      </Link>
                    </div>
                  </div>
                </div>
              )) : (
                <div className="col-12 text-center py-5">
                  <i className="bi bi-search" style={{ fontSize: '3rem', color: '#ddd' }}></i>
                  <p className="text-muted mt-3">No products found matching your search.</p>
                </div>
              )}
            </div>

            {/* Pagination */}
            {data && data.pagination && data.pagination.total_pages > 1 && (
              <nav className="mt-3">
                <ul className="pagination justify-content-center">
                  <li className={`page-item ${page === 1 ? 'disabled' : ''}`}>
                    <button className="page-link" onClick={() => setPage(page - 1)}><i className="bi bi-chevron-left"></i></button>
                  </li>
                  {Array.from({ length: data.pagination.total_pages }, (_, i) => (
                    <li key={i} className={`page-item ${page === i + 1 ? 'active' : ''}`}>
                      <button className="page-link" onClick={() => setPage(i + 1)}
                        style={page === i + 1 ? { background: '#ffc63a', borderColor: '#ffc63a', color: '#212529' } : {}}>
                        {i + 1}
                      </button>
                    </li>
                  ))}
                  <li className={`page-item ${page === data.pagination.total_pages ? 'disabled' : ''}`}>
                    <button className="page-link" onClick={() => setPage(page + 1)}><i className="bi bi-chevron-right"></i></button>
                  </li>
                </ul>
              </nav>
            )}
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
