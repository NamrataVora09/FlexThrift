'use client';

import { useEffect, useState, useRef, ChangeEvent, useMemo } from 'react';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { api } from '@/lib/api';
import { RentalCalendar } from './RentalCalendar';
import { useToast } from '@/lib/toast';
import toast from 'react-hot-toast';
import { confirmToast } from '@/lib/toast-utils';
import { useAuth } from '@/lib/auth-context';

/* ─────────────────────────── types ─────────────────────────── */

interface OfferHistory {
  id: number;
  action: string;
  new_start_date?: string;
  new_end_date?: string;
  created_at: string;
}

interface Offer {
  id: number;
  product_id: number;
  product_title: string;
  product_number?: string;
  product_image?: string;
  product_rental_cost?: number;
  product_rental_deposit?: number;
  product_views?: number;
  dispatch_city?: string;
  dispatch_state?: string;
  seller_id: number;
  buyer_id: number;
  offer_price: number;
  offered_price?: number;
  original_price?: number;
  status: string;
  listing_type: string;
  offer_type?: string;
  seller_remarks?: string;
  buyer_name?: string;
  buyer_mobile?: string;
  buyer_email?: string;
  buyer_rating_avg?: number;
  buyer_rating_count?: number;
  buyer_reliability_score?: number;
  seller_name?: string;
  seller_mobile?: string;
  seller_email?: string;
  seller_rating_avg?: number;
  seller_rating_count?: number;
  dispatch_pin_code?: string;
  message?: string;
  delivery_address?: string;
  delivery_city?: string;
  delivery_state?: string;
  delivery_pin_code?: string;
  deposit_amount?: number;
  created_at: string;
  updated_at?: string;
  accepted_at?: string;
  rental_start_date?: string;
  rental_end_date?: string;
  perspective?: 'buyer' | 'seller' | 'sent' | 'received';
  buyer_rated_seller?: boolean | number;
  seller_rated_buyer?: boolean | number;
  is_product_sold?: number;
  is_rental_blocked?: number;
  linked_order_status?: string;
  contact_viewed_at?: string;
  history?: OfferHistory[];
  rental_cost?: number;
}


const BASE_URL = (process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8080').replace(/\/$/, '');

interface Props {
  role: string;
  apiPath: string;
  perspective: 'buyer' | 'seller' | 'combined';
  noLayout?: boolean;
  noHeader?: boolean;
}

const pillStyles: Record<string, React.CSSProperties> = {
  pending: { background: '#f8f9fa', color: '#666', border: '1px solid #eee' },
  negotiating: { background: '#fff8e1', color: '#d97706', border: '1px solid #fde68a' },
  accepted: { background: '#eaffea', color: '#1a8a1a', border: '1px solid #c9f9c9' },
  rejected: { background: '#fff5f5', color: '#d63031', border: '1px solid #ffeaea' },
  cancelled: { background: '#f8f9fa', color: '#999', border: '1px solid #eee' },
  missed: { background: '#fff3cd', color: '#856404', border: '1px solid #ffeeba' },
};

/* ─────────────────────────── helpers ───────────────────────── */

function historyLabel(action: string) {
  switch (action) {
    case 'initial_offer': return 'Offer Initiated';
    case 'buyer_date_update': return 'Buyer updated dates';
    case 'seller_suggest_dates': return 'Seller suggested new dates';
    case 'buyer_accept_negotiation': return 'Buyer accepted suggested dates';
    default: return action;
  }
}

function historyIcon(action: string) {
  switch (action) {
    case 'initial_offer': return 'fa-solid fa-tag';
    case 'buyer_date_update': return 'fa-solid fa-calendar-plus';
    case 'seller_suggest_dates': return 'fa-solid fa-calendar-days';
    case 'buyer_accept_negotiation': return 'fa-solid fa-calendar-check';
    default: return 'fa-solid fa-clock';
  }
}

const REJECTED_STATUSES = ['rejected', 'cancelled', 'missed'];

function fmtShort(d?: string) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

function fmtFull(d?: string) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function fmtDateTime(d?: string) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function daysBetween(start?: string, end?: string) {
  if (!start || !end) return 0;
  // Use +1 to count days inclusively (e.g., 15th to 17th is 3 days)
  return Math.ceil((new Date(end).getTime() - new Date(start).getTime()) / 86400000) + 1;
}

/** 
 * Robust date comparison helper: converts "YYYY-MM-DD" to YYYYMMDD number.
 * Avoids all timezone/parsing issues of the JS Date object.
 */
function toDateVal(d?: any): number {
  if (!d) return 0;
  try {
    const s = String(d).trim();
    if (!s) return 0;

    // 1. Try ISO format (YYYY-MM-DD)
    const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
      return Number(`${isoMatch[1]}${isoMatch[2]}${isoMatch[3]}`);
    }

    // 2. Try common formats (DD-MM-YYYY or DD/MM/YYYY)
    const commonMatch = s.match(/^(\d{2})[\/\-](\d{2})[\/\-](\d{4})/);
    if (commonMatch) {
      return Number(`${commonMatch[3]}${commonMatch[2]}${commonMatch[1]}`);
    }

    // 3. Last resort: JS Date object
    const date = new Date(s);
    if (!isNaN(date.getTime())) {
      const y = date.getFullYear();
      const m = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return Number(`${y}${m}${day}`);
    }

    // 4. Ultimate fallback: just strip non-digits
    const clean = s.split(' ')[0].replace(/\D/g, '');
    if (clean.length === 8) {
      if (Number(clean.substring(0, 4)) > 1900) return Number(clean); // likely YYYYMMDD
      return Number(clean.substring(4, 8) + clean.substring(2, 4) + clean.substring(0, 2)); // likely DDMMYYYY
    }
    return Number(clean) || 0;
  } catch (e) {
    return 0;
  }
}

function getImageUrl(path?: string) {
  if (!path) return '';
  if (path.startsWith('http')) return path;
  if (path.startsWith('uploads/')) return `${BASE_URL}/${path}`;
  if (path.startsWith('/uploads/')) return `${BASE_URL}${path}`;
  return `${BASE_URL}/uploads/products/${path}`;
}

/* ─────────────────── CSS (exact copy from PHP reference) ───── */

const CSS = `
  /* ── filter tabs (offers_new.php) ── */
  .filter-tabs {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-bottom: 24px;
  }
  .filter-tabs .nav-link {
    padding: 8px 18px;
    border-radius: 50px;
    font-size: 13px;
    font-weight: 700;
    border: 1px solid #eee;
    background: #fff;
    color: #666;
    cursor: pointer;
    transition: all 0.2s;
    text-decoration: none !important;
  }
  .filter-tabs .nav-link:hover { color: #666 !important; background: #fff; border-color: #eee; }
  .filter-tabs .nav-link.active { background: #ffc63a; color: #ffff !important; border-color: #ffc63a; }
  .filter-tabs .nav-link .count-badge { background: rgba(0,0,0,0.08); padding: 2px 8px; border-radius: 20px; font-size: 11px; margin-left: 6px; }
  .filter-tabs .nav-link.active .count-badge { background: rgba(255,255,255,0.25); }

  /* ── product group (seller view) ── */
  .product-group { background: white; border-radius: 20px; overflow: hidden; box-shadow: 0 4px 15px rgba(0,0,0,0.05); margin-bottom: 30px; border: 1px solid #eee; }
  .product-header { background: #fffdf8; padding: 20px 25px; border-bottom: 1px solid #f9e6b3; display: flex; align-items: center; }
  .product-thumb { width: 65px; height: 65px; border-radius: 12px; object-fit: cover; margin-right: 20px; border: 2px solid #ffc63a; flex-shrink: 0; }

  /* ── offer row (seller view) ── */
  .offer-row { padding: 25px; border-bottom: 1px solid #f8f8f8; transition: all 0.3s ease; display: flex; align-items: flex-start; justify-content: space-between; gap: 20px; }
  .offer-row:last-child { border-bottom: none; }
  .offer-row:hover { background-color: #fffef5; }

  /* ── buyer avatar ── */
  .buyer-avatar { width: 45px; height: 45px; background: #fff; color: #ffc63a; border: 1.5px solid #ffc63a; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 1.2rem; margin-right: 15px; font-family: 'Maven Pro', sans-serif; flex-shrink: 0; }

  /* ── buyer contact item ── */
  .buyer-contact-item { display: flex; align-items: center; gap: 6px; font-size: 0.82rem; color: #555; margin-bottom: 3px; }

  /* ── price ── */
  .price-tag { font-family: 'Inter', sans-serif; font-size: 0.88rem; font-weight: 800; color: #ffc63a; }
  .original-price-strikethrough { font-size: 0.72rem; color: #aaa; text-decoration: line-through; }

  /* ── seller status pill ── */
  .status-pill { font-size: 0.6rem; padding: 3px 11px; border-radius: 9999px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; display: inline-block; }
  .status-pending   { background: #f3f4f6; color: #6b7280; }
  .status-accepted  { background: #dcfce7; color: #15803d; }
  .status-rejected  { background: #fee2e2; color: #dc2626; }
  .status-missed    { background: #fff3cd; color: #856404; }
  .status-negotiating { background: #E1F5FE; color: #01579B; }
  .status-cancelled { background: #f1f3f5; color: #868e96; }

  /* ── badge colors ── */
  .badge-rent  { background: #fce7f3; color: #be185d; border-radius: 9999px; font-weight: 700; padding: 3px 11px; }
  .badge-sell  { background: #d1fae5; color: #065f46; border-radius: 9999px; font-weight: 700; padding: 3px 11px; }

  .date-val { font-size: 0.72rem; color: #9ca3af; }
  .product-name-style { font-weight: 700; font-size: 0.82rem; color: #1a1a1a; }
  .product-id-style { font-size: 0.6rem; color: #9ca3af; text-transform: uppercase; letter-spacing: 0.06em; }

  /* ───────────────────────────────────────────────────────────
     BUYER my_offers.php styles
  ─────────────────────────────────────────────────────────── */

  .luxury-item-card { background: white; border-radius: 20px; padding: 24px; border: 1px solid #eee; margin-bottom: 20px; transition: all 0.3s ease; }
  .luxury-item-card:hover { transform: translateY(-3px); box-shadow: 0 10px 25px rgba(0,0,0,0.05); border-color: #ffc63a; }
  .luxury-item-card-grid {
    display: grid;
    grid-template-columns: 240px 1fr;
    gap: 24px;
  }
  .responsive-border {
    border-right: 1px solid #f0f0f0;
    padding-right: 24px;
  }
  @media (max-width: 768px) {
    .luxury-item-card {
      padding: 16px;
    }
    .luxury-item-card-grid {
      grid-template-columns: 1fr;
      row-gap: 20px;
    }
    .responsive-border {
      border-right: none;
      border-bottom: 1px solid #f0f0f0;
      padding-right: 0;
      padding-bottom: 16px;
      margin-bottom: 16px;
    }
    .offer-row {
      flex-direction: column;
      align-items: stretch;
      padding: 16px;
      gap: 16px;
    }
    .buyer-info {
      min-width: 100% !important;
      border-bottom: 1px solid #f0f0f0;
      padding-bottom: 16px;
      margin-bottom: 8px;
    }
    .offer-actions {
      min-width: 100% !important;
      text-align: left !important;
      margin-top: 8px;
    }
    .offer-actions .d-flex {
      align-items: flex-start !important;
    }
    .seller-action-group {
      width: 100%;
      display: flex;
    }
    .seller-action-group button {
      flex: 1;
      text-align: center;
    }
  }
  .item-img { width: 100px; height: 125px; object-fit: cover; border-radius: 12px; }

  /* buyer status pills use pill-* prefix */
  .pill-pending     { background: #f8f9fa; color: #666; border: 1px solid #eee; }
  .pill-accepted    { background: #eaffea; color: #1a8a1a; border: 1px solid #c9f9c9; }
  .pill-rejected    { background: #fff5f5; color: #d63031; border: 1px solid #ffeaea; }
  .pill-cancelled   { background: #f1f3f5; color: #868e96; border: 1px solid #dee2e6; }
  .pill-missed      { background: #fff3cd; color: #856404; border: 1px solid #ffeeba; }
  .pill-negotiating { background: #ffc63a; color: #000; border: 1px solid #ffdb7e; }

  .price-badge { font-size: 1.5rem; font-weight: 800; color: #000; }

  .btn-modern-cancel { background: #fff5f5; color: #d63031; border: 1px solid #ffeaea; padding: 10px 18px; border-radius: 10px; font-weight: 700; transition: 0.2s; cursor: pointer; width: 100%; }
  .btn-modern-cancel:hover { background: #d63031; color: white; }

  /* conflict alert (buyer) */
  .conflict-alert { background: #fff1f2; color: #e11d48; border: 1px solid #fda4af; border-radius: 12px; padding: 12px 16px; margin-top: 15px; font-weight: 700; font-size: 0.85rem; display: flex; align-items: center; gap: 10px; }

  /* no-data box */
  .no-data { padding: 80px 0; text-align: center; background: white; border-radius: 20px; border: 1px solid #eee; }

  /* history */
  .history-item { display: flex; gap: 8px; margin-bottom: 8px; }

  /* change dates modal */
  .rental-date-range-container { border: 1px solid #eee; border-radius: 12px; padding: 15px; transition: 0.3s; cursor: pointer; background: #f8f9fa; }
  .rental-date-range-container:hover { border-color: #ffc63a; background: #fff; }
  .calendar-icon-bg { width: 40px; height: 40px; background: #ffc63a; color: #000; border-radius: 10px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }

  /* admin table */
  .direction-icon { width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 0.9rem; flex-shrink: 0; }
  .direction-sent { background: #fff4e5; color: #ed6c02; }
  .direction-received { background: #e3f2fd; color: #1976d2; }
  .admin-table th { background: #f8f9fa; color: #666; font-size: 0.75rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; padding: 15px 20px; border: none; }
  .admin-table td { padding: 18px 20px; border-bottom: 1px solid #f1f1f1; }
  .admin-table tr:last-child td { border-bottom: none; }
  .admin-table .product-img { width: 45px; height: 45px; border-radius: 8px; object-fit: cover; }

  .btn-yellow {
    background: #ffc63a;
    color: #ffffff;
    border: none;
    padding: 8px 24px;
    border-radius: 50px;
    font-weight: 700;
    cursor: pointer;
    transition: all 0.2s;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }
  .btn-yellow:hover {
    background: #e6b233;
    transform: translateY(-1px);
    box-shadow: 0 4px 12px rgba(255, 198, 58, 0.3);
  }
  .btn-yellow:disabled {
    background: #eee;
    color: rgba(255,255,255,0.7);
    cursor: not-allowed;
    transform: none;
    box-shadow: none;
  }

  .btn-outline-dark-custom {
    background: transparent;
    color: #333;
    border: 1.5px solid #333;
    padding: 8px 24px;
    border-radius: 50px;
    font-weight: 700;
    cursor: pointer;
    transition: all 0.2s;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }
  .btn-outline-dark-custom:hover {
    background: #333;
    color: #fff;
  }
  .btn-outline-dark-custom:disabled {
    border-color: #eee;
    color: #999;
    cursor: not-allowed;
  }

  .btn-red {
    background: #ef4444;
    color: #ffffff;
    border: none;
    padding: 8px 24px;
    border-radius: 50px;
    font-weight: 700;
    cursor: pointer;
    transition: all 0.2s;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }
  .btn-red:hover {
    background: #dc2626;
    transform: translateY(-1px);
    box-shadow: 0 4px 12px rgba(239, 68, 68, 0.3);
  }
  .btn-red:disabled {
    background: #eee;
    color: #999;
    cursor: not-allowed;
  }

  /* ── seller action buttons (matching screenshot) ── */
  .seller-action-group {
    display: inline-flex;
    border-radius: 12px;
    overflow: hidden;
    border: 1px solid #e5e7eb;
    background: #fff;
    box-shadow: 0 2px 4px rgba(0,0,0,0.02);
  }
  .seller-action-group button {
    border: none;
    padding: 10px 24px;
    font-size: 0.95rem;
    cursor: pointer;
    transition: all 0.2s;
    font-family: 'Poppins', sans-serif;
  }
  .seller-action-group .btn-accept {
    background: #ffc63a;
    color: #fff !important;
    font-weight: 800;
  }
  .seller-action-group .btn-accept:hover {
    background: #e6b233;
  }
  .seller-action-group .btn-reject {
    background: #fff;
    color: #6b7280;
    font-weight: 600;
    border-left: 1px solid #e5e7eb;
  }
  .seller-action-group .btn-reject:hover {
    background: #f9fafb;
    color: #111827;
  }
`;

/* ─────────────────────────── main component ────────────────── */

export default function OffersView({ role, apiPath, perspective, noLayout, noHeader }: Props) {
  const { user } = useAuth();
  const { toastSuccess, toastError, toastWarning, resolveMsg } = useToast();
  const [offers, setOffers] = useState<Offer[]>([]);
  const [filter, setFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState({ acceptanceLimitDays: 7, ratingPeriod: 7, rejectionWindowHours: 24, minRentalDays: 3 });
  const [bookedDates, setBookedDates] = useState<{ product_id: number; rental_start_date: string; rental_end_date: string }[]>([]);

  /* modals */
  const [ratingModal, setRatingModal] = useState<{ id: number; title: string; target: 'seller' | 'buyer' } | null>(null);
  const [ratingValue, setRatingValue] = useState(5);
  const [ratingLoading, setRatingLoading] = useState(false);

  const [actionModal, setActionModal] = useState<{ id: number; action: 'accept' | 'reject' | 'cancel'; title: string; offer?: Offer } | null>(null);
  const [remarks, setRemarks] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const [dateModal, setDateModal] = useState<{
    id: number;
    product_id: number;
    title: string;
    start: string;
    end: string;
    price?: number | string;
    type?: string;
    status?: string;
    rentalCostPerDay?: number;
    depositAmount?: number;
    delivery_address?: string;
    delivery_city?: string;
    delivery_state?: string;
    delivery_pin_code?: string;
  } | null>(null);
  const [dateLoading, setDateLoading] = useState(false);

  /* ── change dates modal (buyer) ── */
  const [changeDatesModal, setChangeDatesModal] = useState<{ offer: Offer } | null>(null);
  const [cdStart, setCdStart] = useState('');
  const [cdEnd, setCdEnd] = useState('');
  const [cdAddress, setCdAddress] = useState('');
  const [cdPin, setCdPin] = useState('');
  const [cdLoading, setCdLoading] = useState(false);

  /* ── suggest dates modal (seller) ── */
  const [suggestModal, setSuggestModal] = useState<{ offer: Offer } | null>(null);
  const [sdStart, setSdStart] = useState('');
  const [sdEnd, setSdEnd] = useState('');
  const [sdRemarks, setSdRemarks] = useState('');
  const [bookedRanges, setBookedRanges] = useState<{ start: string; end: string }[]>([]);
  const [sdLoading, setSdLoading] = useState(false);

  useEffect(() => {
    const productId = dateModal?.product_id || suggestModal?.offer?.product_id;
    if (productId) {
      api.get<{ booked_ranges: { start: string; end: string }[] }>(`/product/${productId}/booked-dates`)
        .then(res => { if (res.success && res.data) setBookedRanges(res.data.booked_ranges); })
        .catch(() => { });
    } else {
      setBookedRanges([]);
    }
  }, [dateModal?.product_id, suggestModal?.offer?.product_id]);

  /* ── accept-or-suggest choice modal (seller, rent only) ── */
  const [acceptChoiceModal, setAcceptChoiceModal] = useState<{ offer: Offer } | null>(null);

  /* ── data loading ── */
  const load = () => {
    setLoading(true);
    api.get<Offer[]>(apiPath).then((r: any) => {
      if (r.success && r.data) {
        console.log('Offers loaded from', apiPath, ':', r.data.map((o: Offer) => ({ id: o.id, status: o.status, title: o.product_title })));
        setOffers(r.data);
      }
      if (r.bookedDates) setBookedDates(r.bookedDates);
      if (r.acceptanceLimitDays != null) {
        setSettings({
          acceptanceLimitDays: r.acceptanceLimitDays ?? 7,
          ratingPeriod: (r.ratingPeriod ?? 7) > 0 ? (r.ratingPeriod ?? 7) : 7,
          rejectionWindowHours: r.rejectionWindowHours ?? 24,
          minRentalDays: r.minRentalDays ?? 3,
        });
      }
      setLoading(false);
    });
  };

  useEffect(() => { load(); }, [apiPath, perspective]);

  /* ── accept / reject / cancel ── */
  const handleAction = async () => {
    if (!actionModal) return;
    setActionLoading(true);
    let res;
    if (actionModal.action === 'accept') res = await api.post(`/seller/accept-offer/${actionModal.id}`, { remarks });
    else if (actionModal.action === 'reject') res = await api.post(`/seller/reject-offer/${actionModal.id}`, { remarks });
    else res = await api.post(`/buyer/cancel-offer/${actionModal.id}`);
    setActionLoading(false);
    if (res?.success) {
      toastSuccess('offer_action_success', `Offer ${actionModal.action === 'accept' ? 'accepted' : actionModal.action === 'reject' ? 'rejected' : 'cancelled'}!`);
      setActionModal(null);
      setRemarks('');
      load();
    }
    else toastError('offer_action_failed', res?.message || 'Action failed. Please try again.');
  };

  /* ── rating ── */
  const handleRateSubmit = async () => {
    if (!ratingModal) return;
    setRatingLoading(true);
    const endpoint = ratingModal.target === 'seller' ? '/buyer/rate-seller' : '/seller/rate-buyer';
    const res = await api.post<any>(endpoint, { offer_id: ratingModal.id, rating: 5 });
    setRatingLoading(false);
    if (res.success) {
      toastSuccess('offer_rating_submitted', 'Rating submitted successfully!');
      setRatingModal(null);
      load();
    }
    else toastError('offer_rating_failed', res.message || 'Failed to submit rating. Please try again.');
  };

  /* ── update dates ── */
  const handleUpdateDates = async () => {
    if (!dateModal) return;
    setDateLoading(true);

    const dailyRate = Number(dateModal.rentalCostPerDay || 0);
    const days = daysBetween(dateModal.start, dateModal.end);
    const computedPrice = (dateModal.type === 'rent' && dailyRate > 0 && days > 0) ? (days * dailyRate) : Number(dateModal.price || 0);

    const payload = {
      rental_start_date: dateModal.start,
      rental_end_date: dateModal.end,
      offer_price: computedPrice,
      delivery_address: dateModal.delivery_address,
      delivery_city: dateModal.delivery_city,
      delivery_state: dateModal.delivery_state,
      delivery_pin_code: dateModal.delivery_pin_code
    };

    const res = await api.post(`/buyer/update-offer-dates/${dateModal.id}`, payload);
    setDateLoading(false);
    if (res?.success) {
      toastSuccess('offer_update_success', 'Offer updated successfully!');
      setDateModal(null);
      load();
    }
    else toastError('offer_update_failed', res?.message || 'Failed to update offer.');
  };

  /* ── open change dates modal ── */
  const openChangeDates = (offer: Offer) => {
    setChangeDatesModal({ offer });
    setCdStart(offer.rental_start_date || '');
    setCdEnd(offer.rental_end_date || '');
    setCdAddress(offer.delivery_address || '');
    setCdPin(offer.delivery_pin_code || '');
  };

  /* ── submit changed dates ── */
  const submitChangeDates = async () => {
    if (!changeDatesModal) return;
    const { offer } = changeDatesModal;
    const days = daysBetween(cdStart, cdEnd);
    if (days < settings.minRentalDays) {
      toastWarning('rental_min_days_error', `Minimum ${settings.minRentalDays} days rental required. You selected ${days} day(s).`, { min: String(settings.minRentalDays), selected: String(days) });
      return;
    }
    if (!cdAddress || !cdPin) { toastWarning('offer_address_required', 'Please fill in your delivery address and pin code.'); return; }
    setCdLoading(true);
    const res = await api.post(`/buyer/update-offer-dates/${offer.id}`, {
      rental_start_date: cdStart,
      rental_end_date: cdEnd,
      delivery_address: cdAddress,
      delivery_pin_code: cdPin,
      offer_price: Math.round(days * Number(offer.rental_cost ?? offer.product_rental_cost ?? 0)),
    });
    setCdLoading(false);
    if (res?.success) {
      toastSuccess('offer_dates_updated', 'Rental dates updated successfully!');
      setChangeDatesModal(null);
      load();
    }
    else toastError('offer_dates_failed', res?.message || 'Failed to update rental dates.');
  };

  /* ── submit seller date suggestion ── */
  const submitSuggestDates = async () => {
    if (!suggestModal) return;
    if (!sdStart || !sdEnd) { toastWarning('offer_date_required', 'Please select both start and end dates.'); return; }

    const days = daysBetween(sdStart, sdEnd);
    if (days < settings.minRentalDays) {
      toastWarning('rental_min_days_error', `Minimum ${settings.minRentalDays} days rental required. You selected ${days} day(s).`, { min: String(settings.minRentalDays), selected: String(days) });
      return;
    }

    setSdLoading(true);
    const res = await api.post(`/seller/suggest-dates/${suggestModal.offer.id}`, {
      rental_start_date: sdStart,
      rental_end_date: sdEnd,
      remarks: sdRemarks,
    });
    setSdLoading(false);
    if (res?.success) {
      toastSuccess('offer_suggestion_sent', 'Date suggestion sent to buyer!');
      setSuggestModal(null);
      setSdStart(''); setSdEnd(''); setSdRemarks('');
      load();
    } else {
      toastError('offer_suggestion_failed', res?.message || 'Failed to send date suggestion.');
    }
  };

  /* ── buyer accepts seller-suggested dates ── */
  const handleAcceptDates = async (offer: Offer) => {
    const res = await api.post(`/buyer/confirmDateChange/${offer.id}`, {});
    if (res?.success) {
      toastSuccess('offer_dates_accepted', 'Dates accepted! Deal is finalized.');
      load();
    } else {
      toastError('offer_action_failed', res?.message || 'Action failed. Please try again.');
    }
  };

  /* ── computed ── */
  const productStatusMap = useMemo(() => {
    const map: Record<number, { isSold: boolean; bookedRanges: { start: number; end: number; id: number }[] }> = {};
    offers.forEach(o => {
      if (o.status === 'accepted') {
        const pid = Number(o.product_id);
        if (!map[pid]) map[pid] = { isSold: false, bookedRanges: [] };
        if (o.listing_type === 'sell') map[pid].isSold = true;
        else if (o.listing_type === 'rent' && o.rental_start_date && o.rental_end_date) {
          map[pid].bookedRanges.push({
            start: toDateVal(o.rental_start_date),
            end: toDateVal(o.rental_end_date),
            id: o.id
          });
        }
      }
    });
    return map;
  }, [offers]);

  /**
   * Unified conflict detection logic.
   * Returns conflict info if found, else null.
   */
  const getRentalConflict = (o: Offer): { start: string; end: string; source: 'order' | 'offer'; id?: number } | null => {
    if ((o.offer_type ?? o.listing_type) !== 'rent') return null;
    const status = o.status;
    if (status !== 'pending' && status !== 'negotiating') return null;

    if (!o.rental_start_date || !o.rental_end_date) return null;

    const s1 = toDateVal(o.rental_start_date);
    const e1 = toDateVal(o.rental_end_date);

    // Safety check: if dates are invalid or start > end, we can't check for conflict
    if (!s1 || !e1 || s1 > e1) return null;

    // 1. Check backend-confirmed bookedDates (from orders table)
    for (const b of bookedDates) {
      if (Number(b.product_id) === Number(o.product_id)) {
        const s2 = toDateVal(b.rental_start_date);
        const e2 = toDateVal(b.rental_end_date);

        if (s2 && e2) {
          // Standard overlap check: (Start1 <= End2) AND (End1 >= Start2)
          const overlap = (s1 <= e2 && e1 >= s2);
          if (overlap) {
            return { start: b.rental_start_date, end: b.rental_end_date, source: 'order' };
          }
        }
      }
    }

    // 2. Check accepted offers in the current list
    const pid = Number(o.product_id);
    const ps = productStatusMap[pid];
    if (ps && ps.bookedRanges) {
      for (const r of ps.bookedRanges) {
        // Self-exclusion: Don't conflict with yourself
        if (Number(r.id) === Number(o.id)) continue;

        // Standard overlap check: (Start1 <= End2) AND (End1 >= Start2)
        const overlap = (s1 <= r.end && e1 >= r.start);
        if (overlap) {
          // find the offer to get raw date strings for display
          const other = offers.find(x => Number(x.id) === Number(r.id));
          return {
            start: other?.rental_start_date || '?',
            end: other?.rental_end_date || '?',
            source: 'offer',
            id: r.id
          };
        }
      }
    }

    return null;
  };

  const isRentalBlocked = (o: Offer) => !!getRentalConflict(o);
  const isRentalConflict = (o: Offer) => !!getRentalConflict(o);

  const isSoldOut = (o: Offer) => {
    if (o.listing_type !== 'sell') return false;
    return !!(productStatusMap[o.product_id]?.isSold || (o.is_product_sold && o.is_product_sold > 0));
  };


  const byTime = (a: Offer, b: Offer) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime();

  const perspectiveOffers = useMemo(() => {
    return offers.filter(o => {
      if (perspective === 'buyer' && o.perspective && o.perspective !== 'sent') return false;
      if (perspective === 'seller' && o.perspective && o.perspective !== 'received') return false;
      return true;
    });
  }, [offers, perspective]);

  const sorted = useMemo(() => {
    const all = [...perspectiveOffers];
    // negotiating is grouped with pending (no separate tab)
    const p = all.filter(o => o.status === 'pending' || o.status === 'negotiating').sort(byTime);
    const r = all.filter(o => REJECTED_STATUSES.includes(o.status)).sort(byTime);
    const a = all.filter(o => o.status === 'accepted').sort(byTime);
    return [...p, ...r, ...a];
  }, [perspectiveOffers]);

  const filtered = (() => {
    // Step 1: apply perspective + search to get the candidate pool
    const pool = sorted.filter(o => {
      if (perspective === 'buyer' && o.perspective && o.perspective !== 'sent') return false;
      if (perspective === 'seller' && o.perspective && o.perspective !== 'received') return false;
      if (!search.trim()) return true;
      const q = search.trim().toLowerCase();
      return (
        o.product_title?.toLowerCase().includes(q) ||
        o.buyer_name?.toLowerCase().includes(q) ||
        o.seller_name?.toLowerCase().includes(q) ||
        o.product_number?.toLowerCase().includes(q) ||
        o.delivery_city?.toLowerCase().includes(q) ||
        o.dispatch_city?.toLowerCase().includes(q)
      );
    });

    // Step 2: when no status filter active, return everything (already grouped)
    if (filter === '') return pool;

    // Step 3 (product-level filter): find all product_ids that have ≥1 offer matching the status
    const statusMatch = (o: Offer) => {
      if (filter === 'rejected') return REJECTED_STATUSES.includes(o.status);
      // 'pending' tab also shows negotiating offers
      if (filter === 'pending') return o.status === 'pending' || o.status === 'negotiating';
      return o.status === filter;
    };
    const matchingProductIds = new Set(
      pool.filter(o => statusMatch(o)).map(o => o.product_id)
    );

    // Step 4: return ALL offers belonging to those qualifying products
    return pool.filter(o => matchingProductIds.has(o.product_id));
  })();

  /* ── render ── */
  const content = (
    <div className={noLayout ? '' : 'container-fluid py-4'}>
      <style>{CSS}</style>
      {perspective === 'seller' && user && Number(user.blocked_seller) === 1 && user.role !== 'admin' && user.role !== 'super_admin' && (
        <div className="container-fluid p-4 p-md-5 d-flex align-items-center justify-content-center" style={{ minHeight: '70vh' }}>
          <div className="text-center p-5 shadow-sm" style={{ maxWidth: 500, background: '#fff', borderRadius: 24, border: '1px solid #fee2e2' }}>
            <div className="mb-4" style={{ width: 80, height: 80, background: '#fee2e2', borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
              <i className="bi bi-shield-lock-fill" style={{ fontSize: '2.5rem', color: '#ef4444' }}></i>
            </div>
            <h3 style={{ fontWeight: 800, color: '#1a1a1a', marginBottom: 15 }}>Seller Offers Restricted</h3>
            <p className="text-muted mb-4" style={{ lineHeight: 1.6 }}>
              Your seller access has been restricted by the administrator. You are currently unable to accept, reject, or manage incoming offers.
            </p>
            <div className="p-3 mb-4" style={{ background: '#f9fafb', borderRadius: 12, border: '1px solid #eee', fontSize: '0.9rem' }}>
              <i className="bi bi-info-circle me-2" style={{ color: '#6b7280' }}></i>
              Please contact platform support for more information regarding your account status.
            </div>
          </div>
        </div>
      )}

      {perspective === 'buyer' && user && Number(user.blocked_buyer) === 1 && user.role !== 'admin' && user.role !== 'super_admin' && (
        <div className="container-fluid p-4 p-md-5 d-flex align-items-center justify-content-center" style={{ minHeight: '70vh' }}>
          <div className="text-center p-5 shadow-sm" style={{ maxWidth: 500, background: '#fff', borderRadius: 24, border: '1px solid #fee2e2' }}>
            <div className="mb-4" style={{ width: 80, height: 80, background: '#fee2e2', borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
              <i className="bi bi-shield-lock-fill" style={{ fontSize: '2.5rem', color: '#ef4444' }}></i>
            </div>
            <h3 style={{ fontWeight: 800, color: '#1a1a1a', marginBottom: 15 }}>Buyer Offers Restricted</h3>
            <p className="text-muted mb-4" style={{ lineHeight: 1.6 }}>
              Your buyer access has been restricted by the administrator. You are currently unable to make new offers or manage your sent proposals.
            </p>
            <div className="p-3 mb-4" style={{ background: '#f9fafb', borderRadius: 12, border: '1px solid #eee', fontSize: '0.9rem' }}>
              <i className="bi bi-info-circle me-2" style={{ color: '#6b7280' }}></i>
              Please contact platform support for more information regarding your account status.
            </div>
          </div>
        </div>
      )}

      {((perspective === 'seller' && user && Number(user.blocked_seller) === 1 && user.role !== 'admin' && user.role !== 'super_admin') || (perspective === 'buyer' && user && Number(user.blocked_buyer) === 1 && user.role !== 'admin' && user.role !== 'super_admin')) ? null : (
        <>

          {!noHeader && (
            <div className="d-flex justify-content-between align-items-center mb-4">
              <div>
                <h2 style={{ fontFamily: 'Poppins', fontWeight: 500, fontSize: 26, color: '#1a1a1a', marginBottom: 4 }}>
                  {perspective === 'buyer'
                    ? 'Sent Proposals'
                    : 'Offers Received'}
                </h2>
                <p className="text-muted mb-0">
                  {perspective === 'buyer'
                    ? 'Track offers and negotiation status with sellers.'
                    // Gemini-B3_2026-12-20 START
                    // : 'Manage buying requests and rental bookings on Flex Market'}
                    : 'Manage buying requests and rental bookings on FlexThrift'}
                    {/* Gemini-B3_2026-12-20 END */}
                </p>
              </div>
            </div>
          )}

          {/* Status Filter + Search */}
          <div className="d-flex flex-wrap align-items-center gap-3 mb-4">
            <div className="filter-tabs mb-0">
              {[
                { key: '', label: 'All', count: sorted.length },
                { key: 'pending', label: 'Pending', count: perspectiveOffers.filter(o => o.status === 'pending' || o.status === 'negotiating').length },
                { key: 'accepted', label: 'Accepted', count: perspectiveOffers.filter(o => o.status === 'accepted').length },
                { key: 'rejected', label: 'Rejected', count: perspectiveOffers.filter(o => REJECTED_STATUSES.includes(o.status)).length },
              ].map(({ key, label, count }) => (
                <button key={key} className={`nav-link ${filter === key ? ' active' : ''}`} onClick={() => setFilter(key)}>
                  {label}<span className="count-badge">{count}</span>
                </button>
              ))}
            </div>
            <div className="input-group" style={{ maxWidth: 280 }}>
              <span className="input-group-text bg-white border-end-0" style={{ borderRadius: '12px 0 0 12px', border: '1px solid #eee' }}>
                <i className="bi bi-search text-muted" style={{ fontSize: '0.85rem' }}></i>
              </span>
              <input
                type="text"
                className="form-control border-start-0"
                placeholder="Search offers…"
                value={search}
                onChange={e => setSearch(e.target.value)}
                style={{ borderRadius: '0 12px 12px 0', border: '1px solid #eee', borderLeft: 'none', fontSize: '0.88rem' }}
              />
              {search && (
                <button className="btn btn-link position-absolute end-0 top-50 translate-middle-y pe-2 text-muted" style={{ zIndex: 5, fontSize: '0.8rem' }} onClick={() => setSearch('')}>
                  <i className="bi bi-x-lg"></i>
                </button>
              )}
            </div>
          </div>

          {loading ? (
            <div className="text-center py-5">
              <div className="spinner-border" style={{ color: '#ffc63a' }}></div>
            </div>
          ) : filtered.length === 0 ? (
            <div className="no-data shadow-sm">
              <i className="bi bi-inbox" style={{ fontSize: 64, color: '#ccc' }}></i>
              <h5 className="mt-3 text-muted">No offers found</h5>
            </div>
          ) : perspective === 'seller' ? (
            <SellerView
              offers={filtered}
              settings={settings}
              isRentalBlocked={isRentalBlocked}
              getRentalConflict={getRentalConflict}
              onAccept={o => {
                if ((o.offer_type ?? o.listing_type) === 'rent') {
                  setAcceptChoiceModal({ offer: o });
                } else {
                  setActionModal({ id: o.id, action: 'accept', title: o.product_title, offer: o });
                  setRemarks('');
                }
              }}
              onReject={o => { setActionModal({ id: o.id, action: 'reject', title: o.product_title, offer: o }); setRemarks(''); }}
              onRate={o => { setRatingModal({ id: o.id, title: o.product_title, target: 'buyer' }); setRatingValue(5); }}
              user={user}
            />
          ) : perspective === 'buyer' ? (
            <BuyerView
              offers={filtered}
              settings={settings}
              isRentalConflict={isRentalConflict}
              getRentalConflict={getRentalConflict}
              isSoldOut={isSoldOut}
              onCancel={o => setActionModal({ id: o.id, action: 'cancel', title: o.product_title })}
              onRate={o => { setRatingModal({ id: o.id, title: o.product_title, target: 'seller' }); setRatingValue(5); }}
              onUpdateDates={o => setDateModal({
                id: o.id,
                product_id: o.product_id,
                title: o.product_title,
                start: o.rental_start_date || '',
                end: o.rental_end_date || '',
                price: o.offered_price ?? o.offer_price,
                type: o.offer_type ?? o.listing_type,
                status: o.status,
                rentalCostPerDay: Number(o.product_rental_cost ?? o.rental_cost ?? 0),
                depositAmount: Number(o.product_rental_deposit ?? o.deposit_amount ?? 0),
                delivery_address: o.delivery_address || '',
                delivery_city: o.delivery_city || '',
                delivery_state: o.delivery_state || '',
                delivery_pin_code: o.delivery_pin_code || ''
              })}
              onAcceptDates={handleAcceptDates}
            />
          ) : (
            <BuyerView
              offers={filtered}
              settings={settings}
              role={role}
              isRentalConflict={isRentalConflict}
              getRentalConflict={getRentalConflict}
              isSoldOut={isSoldOut}
              onAccept={o => (o.offer_type ?? o.listing_type) === 'rent' ? setAcceptChoiceModal({ offer: o }) : setActionModal({ id: o.id, action: 'accept', title: o.product_title, offer: o })}
              onReject={o => { setActionModal({ id: o.id, action: 'reject', title: o.product_title, offer: o }); setRemarks(''); }}
              onCancel={o => setActionModal({ id: o.id, action: 'cancel', title: o.product_title })}
              onRate={o => { setRatingModal({ id: o.id, title: o.product_title, target: 'seller' }); setRatingValue(5); }}
              onUpdateDates={o => setDateModal({
                id: o.id,
                product_id: o.product_id,
                title: o.product_title,
                start: o.rental_start_date || '',
                end: o.rental_end_date || '',
                price: o.offered_price ?? o.offer_price,
                type: o.offer_type ?? o.listing_type,
                status: o.status,
                rentalCostPerDay: Number(o.product_rental_cost ?? o.rental_cost ?? 0),
                depositAmount: Number(o.product_rental_deposit ?? o.deposit_amount ?? 0),
                delivery_address: o.delivery_address || '',
                delivery_city: o.delivery_city || '',
                delivery_state: o.delivery_state || '',
                delivery_pin_code: o.delivery_pin_code || ''
              })}
              onAcceptDates={handleAcceptDates}
            />
          )}
        </>
      )}
    </div>
  );

  const modals = (
    <>
      {/* ── Accept / Reject / Cancel Modal ── */}
      {actionModal && (
        <div className="modal d-block" tabIndex={-1} style={{ background: 'rgba(0,0,0,0.5)', zIndex: 9999 }} onClick={() => setActionModal(null)}>
          <div className="modal-dialog modal-dialog-centered" onClick={e => e.stopPropagation()}>
            <div className="modal-content border-0 shadow-lg rounded-4">
              <div className="modal-header border-0 pb-0 px-4 pt-4">
                <h5 className="modal-title fw-bold">
                  {actionModal.action === 'cancel'
                    ? 'Cancel Proposal?'
                    : actionModal.action === 'accept'
                      ? 'Accept Offer'
                      : actionModal.offer?.status === 'accepted'
                        ? 'Retract Acceptance?'
                        : 'Reject Offer'}
                </h5>
                <button type="button" className="btn-close" onClick={() => setActionModal(null)}></button>
              </div>
              <div className="modal-body px-4 pt-3">
                <p className="text-muted">
                  {actionModal.action === 'cancel'
                    ? `Are you sure you want to withdraw this offer on "${actionModal.title}"? This action cannot be undone.`
                    : actionModal.action === 'accept'
                      ? `Accept offer on "${actionModal.title}"?`
                      : actionModal.offer?.status === 'accepted'
                        ? `You are about to retract your acceptance of the offer on "${actionModal.title}". The linked order will be cancelled and the product will be relisted. This action cannot be undone.`
                        : `Reject offer on "${actionModal.title}"?`}
                </p>
                {actionModal.action !== 'cancel' && (
                  <>
                    <label className="form-label fw-bold small text-uppercase">Remarks (optional)</label>
                    <textarea className="form-control rounded-3" rows={3} value={remarks} onChange={e => setRemarks(e.target.value)} placeholder="Add remarks…" />
                  </>
                )}
              </div>
              <div className="modal-footer border-0 px-4 pb-4">
                <button className="btn btn-light rounded-pill px-4" onClick={() => setActionModal(null)}>
                  {actionModal.action === 'cancel' ? 'No, keep it' : 'cancel'}
                </button>
                <button
                  className={`btn rounded-pill px-4 fw-bold ${actionModal.action === 'accept' ? 'btn-yellow' : 'btn-red'}`}
                  onClick={handleAction}
                  disabled={actionLoading}
                >
                  {actionLoading ? 'Processing…'
                    : actionModal.action === 'cancel'
                      ? 'Yes, withdraw it!'
                      : actionModal.action === 'accept'
                        ? 'Accept'
                        : actionModal.offer?.status === 'accepted'
                          ? 'Yes, Retract Acceptance'
                          : 'Reject'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Rating Modal ── */}
      {ratingModal && (
        <div className="modal d-block" tabIndex={-1} style={{ background: 'rgba(0,0,0,0.5)', zIndex: 9999 }} onClick={() => setRatingModal(null)}>
          <div className="modal-dialog modal-dialog-centered" onClick={e => e.stopPropagation()}>
            <div className="modal-content border-0 shadow-lg rounded-4">
              <div className="modal-header border-0 pb-0 px-4 pt-4">
                <h5 className="modal-title fw-bold">Reward User</h5>
                <button type="button" className="btn-close" onClick={() => setRatingModal(null)}></button>
              </div>
              <div className="modal-body p-4 text-center">
                <p className="text-muted mb-4">You are about to give <strong>+1 Point</strong> for <strong>{ratingModal.title}</strong>.</p>
                <div className="d-flex justify-content-center mb-3">
                  <div style={{ width: 80, height: 80, borderRadius: '50%', background: '#ffc63a22', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <i className="bi bi-star-fill" style={{ fontSize: '3rem', color: '#ffc63a' }}></i>
                  </div>
                </div>
                <div className="h5 fw-bold text-gold">
                  Give +1 Point!
                </div>
              </div>
              <div className="modal-footer border-0 px-4 pb-4">
                <button className="btn btn-light rounded-pill px-4" onClick={() => setRatingModal(null)}>Cancel</button>
                <button className="bg-gold text-white py-2 rounded-pill px-4 fw-bold" onClick={handleRateSubmit} disabled={ratingLoading}>
                  {ratingLoading ? 'Submitting…' : 'Yes, Give Point'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Date/Offer Update Modal ── */}
      {dateModal && (
        <div className="modal d-block" tabIndex={-1} style={{ background: 'rgba(0,0,0,0.5)', zIndex: 9999 }} onClick={() => setDateModal(null)}>
          <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable" onClick={e => e.stopPropagation()}>
            <div className="modal-content border-0 shadow-lg rounded-4">
              <div className="modal-header border-bottom px-4 pt-4">
                <h5 className="modal-title fw-bold">
                  <i className="bi bi-calendar3 me-2" style={{ color: '#ffc63a' }}></i>
                  {dateModal.status === 'rejected' ? 'Make Offer Again' : 'Update Rental Details'}
                </h5>
                <button type="button" className="btn-close" onClick={() => setDateModal(null)}></button>
              </div>
              <div className="modal-body p-4">
                <p className="text-muted small mb-4">
                  {dateModal.status === 'rejected'
                    ? `You are re-submitting your offer for "${dateModal.title}".`
                    : `Modify the proposal details for "${dateModal.title}"`}
                </p>

                {dateModal.type === 'rent' && (
                  <div className="mb-4">
                    <div className="d-flex align-items-center justify-content-between mb-2">
                      <span className="fw-bold small">Select Rental Dates</span>
                    </div>
                    <RentalCalendar
                      bookedRanges={bookedRanges}
                      startDate={dateModal.start}
                      endDate={dateModal.end}
                      onRangeChange={(start, end) => setDateModal({ ...dateModal, start, end })}
                      minRentalDays={settings.minRentalDays || 3}
                    />

                    <div className="mt-4 mb-3">
                      <label className="form-label fw-bold small">Deposit Amount (₹)</label>
                      <input
                        type="text"
                        className="form-control bg-light rounded-3"
                        value={Number(dateModal.depositAmount || 0).toLocaleString('en-IN')}
                        readOnly
                        style={{ cursor: 'not-allowed' }}
                      />
                    </div>
                  </div>
                )}

                <div className="mb-4">
                  <label className="form-label fw-bold small">Offer Price (₹)</label>
                  {(() => {
                    const daily = Number(dateModal.rentalCostPerDay ?? 0);
                    const days = daysBetween(dateModal.start, dateModal.end);
                    const computed = (dateModal.type === 'rent' && daily > 0 && days > 0)
                      ? Math.round(days * daily)
                      : Number(dateModal.price || 0);
                    return (
                      <input
                        type="text"
                        className="form-control bg-warning bg-opacity-10 border-warning fw-bold"
                        value={`₹${computed.toLocaleString('en-IN')}`}
                        readOnly
                        style={{ cursor: 'default' }}
                      />
                    );
                  })()}
                  {dateModal.type === 'rent' && (dateModal.rentalCostPerDay ?? 0) > 0 && dateModal.start && dateModal.end && (
                    <small className="text-muted mt-1 d-block">
                      Calculated: ₹{Number(dateModal.rentalCostPerDay || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })} × {daysBetween(dateModal.start, dateModal.end)} days
                    </small>
                  )}
                </div>

                <div className="mb-3">
                  <label className="form-label fw-bold small">Delivery Address</label>
                  <textarea
                    className="form-control rounded-3 mb-2"
                    rows={2}
                    value={dateModal.delivery_address}
                    onChange={e => setDateModal({ ...dateModal, delivery_address: e.target.value })}
                    placeholder="Street, House No, Landmark"
                  />
                  <div className="row g-2">
                    <div className="col-6">
                      <input type="text" className="form-control rounded-3" value={dateModal.delivery_city} onChange={e => setDateModal({ ...dateModal, delivery_city: e.target.value })} placeholder="City" />
                    </div>
                    <div className="col-6">
                      <input type="text" className="form-control rounded-3" value={dateModal.delivery_state} onChange={e => setDateModal({ ...dateModal, delivery_state: e.target.value })} placeholder="State" />
                    </div>
                    <div className="col-12">
                      <input type="text" className="form-control rounded-3" value={dateModal.delivery_pin_code} maxLength={6} onChange={e => setDateModal({ ...dateModal, delivery_pin_code: e.target.value.replace(/\D/g, '') })} placeholder="PIN Code" />
                    </div>
                  </div>
                </div>
              </div>
              <div className="modal-footer border-0 px-4 pb-4 mt-0">
                <button className="btn btn-light rounded-pill px-4" onClick={() => setDateModal(null)}>Cancel</button>
                <button
                  className="btn btn-dark rounded-pill px-4 fw-bold"
                  onClick={handleUpdateDates}
                  disabled={dateLoading || (dateModal.type === 'rent' && (!dateModal.start || !dateModal.end))}
                >
                  {dateLoading ? 'Wait…' : (dateModal.status === 'rejected' ? 'Submit Offer' : 'Update Offer')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Accept-or-Suggest choice modal (seller, rent offers) ── */}
      {acceptChoiceModal && (
        <div className="modal d-block" tabIndex={-1} style={{ background: 'rgba(0,0,0,0.5)', zIndex: 9999 }} onClick={() => setAcceptChoiceModal(null)}>
          <div className="modal-dialog modal-dialog-centered" onClick={e => e.stopPropagation()}>
            <div className="modal-content border-0 shadow-lg rounded-4">
              <div className="modal-header border-0 pb-0 px-4 pt-4">
                <h5 className="modal-title fw-bold">Accept Offer</h5>
                <button type="button" className="btn-close" onClick={() => setAcceptChoiceModal(null)}></button>
              </div>
              <div className="modal-body px-4 pt-2 pb-4">
                <p className="text-muted small mb-4">Choose how you want to accept this offer for <strong>{acceptChoiceModal.offer.product_title}</strong>.</p>
                <div className="d-grid gap-3">
                  <button
                    className="btn-yellow fw-bold flex flex-column justify-content-center align-items-center rounded-3 py-3"
                    onClick={() => {
                      const o = acceptChoiceModal.offer;
                      setAcceptChoiceModal(null);
                      setActionModal({ id: o.id, action: 'accept', title: o.product_title, offer: o });
                      setRemarks('');
                    }}
                  >
                    <i className="bi bi-check-circle-fill me-2"></i>
                    Accept As-Is
                    <div className="small fw-normal opacity-75 mt-1">
                      Confirm the buyer's dates: {acceptChoiceModal.offer.rental_start_date ? `${fmtShort(acceptChoiceModal.offer.rental_start_date)} → ${fmtShort(acceptChoiceModal.offer.rental_end_date)}` : 'N/A'}
                    </div>
                  </button>
                  <button
                    className="btn btn-outline-primary fw-bold rounded-3 py-3"
                    onClick={() => {
                      const o = acceptChoiceModal.offer;
                      setAcceptChoiceModal(null);
                      setSdStart(o.rental_start_date || '');
                      setSdEnd(o.rental_end_date || '');
                      setSdRemarks('');
                      setSuggestModal({ offer: o });
                    }}
                  >
                    <i className="bi bi-calendar-range me-2"></i>
                    Accept with Different Dates
                    <div className="small fw-normal opacity-75 mt-1">Propose new rental dates for the buyer to review</div>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Seller suggest-dates modal ── */}
      {suggestModal && (
        <div className="modal d-block" tabIndex={-1} style={{ background: 'rgba(0,0,0,0.5)', zIndex: 9999 }} onClick={() => setSuggestModal(null)}>
          <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable" onClick={e => e.stopPropagation()}>
            <div className="modal-content border-0 shadow-lg rounded-4">
              <div className="modal-header border-bottom px-4 pt-4">
                <h5 className="modal-title fw-bold">
                  <i className="bi bi-calendar-plus me-2" style={{ color: '#ffc63a' }}></i>
                  Suggest New Dates
                </h5>
                <button type="button" className="btn-close" onClick={() => setSuggestModal(null)}></button>
              </div>
              <div className="modal-body p-4">
                <p className="text-muted small mb-4">
                  Suggest alternate dates for <strong>{suggestModal.offer.product_title}</strong>. The buyer will need to accept these before the deal is finalised.
                </p>
                <div className="mb-4">
                  <RentalCalendar
                    bookedRanges={bookedRanges}
                    startDate={sdStart}
                    endDate={sdEnd}
                    onRangeChange={(start, end) => { setSdStart(start); setSdEnd(end); }}
                    minRentalDays={settings.minRentalDays || 3}
                  />
                </div>
                <div className="mb-4">
                  <label className="form-label small fw-bold">Estimated Price (₹)</label>
                  {(() => {
                    const daily = Number(suggestModal.offer.product_rental_cost ?? suggestModal.offer.rental_cost ?? 0);
                    const days = daysBetween(sdStart, sdEnd);
                    const computed = (daily > 0 && days > 0) ? (days * daily) : 0;
                    return (
                      <input
                        type="text"
                        className="form-control bg-warning bg-opacity-10 border-warning fw-bold"
                        value={`₹${computed.toLocaleString('en-IN')}`}
                        readOnly
                        style={{ cursor: 'default' }}
                      />
                    );
                  })()}
                  {sdStart && sdEnd && (
                    <small className="text-muted mt-1 d-block">
                      Recalculated: ₹{Number(suggestModal.offer.product_rental_cost ?? suggestModal.offer.rental_cost ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })} × {daysBetween(sdStart, sdEnd)} days
                    </small>
                  )}
                </div>

                <label className="form-label fw-bold small">Note to Buyer (optional)</label>
                <textarea
                  className="form-control rounded-3"
                  rows={2}
                  value={sdRemarks}
                  onChange={e => setSdRemarks(e.target.value)}
                  placeholder="e.g. Original dates not available, suggest alternative…"
                />
              </div>
              <div className="modal-footer border-0 px-4 pb-4 mt-0">
                <button className="btn btn-light rounded-pill px-4" onClick={() => setSuggestModal(null)}>Cancel</button>
                <button
                  className="btn btn-dark rounded-pill px-4 fw-bold"
                  onClick={submitSuggestDates}
                  disabled={sdLoading || !sdStart || !sdEnd}
                >
                  {sdLoading ? 'Sending…' : 'Send Suggestion'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );

  if (noLayout) return <>{content}{modals}</>;
  return (
    <DashboardLayout requiredRoles={[role]}>
      {content}
      {modals}
    </DashboardLayout>
  );
}

/* ═══════════════════════════════════════════════════════════════
   REJECTION WINDOW COUNTDOWN
═══════════════════════════════════════════════════════════════ */

function useNow(intervalMs = 60000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

function RejectionCountdown({ acceptedAt, windowHours }: { acceptedAt: string; windowHours: number }) {
  const now = useNow(10000);
  const expiryMs = new Date(acceptedAt).getTime() + windowHours * 3600000;
  const remainMs = expiryMs - now;
  if (remainMs <= 0) return null;
  const h = Math.floor(remainMs / 3600000);
  const m = Math.floor((remainMs % 3600000) / 60000);
  return (
    <div style={{ fontSize: '0.72rem', color: '#b45309', background: '#fff8e1', border: '1px solid #fde68a', borderRadius: 6, padding: '3px 8px', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
      <i className="bi bi-clock" style={{ fontSize: '0.7rem' }}></i>
      {h > 0 ? `${h}h ${m}m` : `${m}m`} left to retract
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   SELLER VIEW  —  grouped by product, matches offers_new.php
═══════════════════════════════════════════════════════════════ */

interface SellerViewProps {
  offers: Offer[];
  settings: { acceptanceLimitDays: number; ratingPeriod: number; rejectionWindowHours: number };
  isRentalBlocked: (o: Offer) => boolean;
  getRentalConflict: (o: Offer) => { start: string; end: string; source: 'order' | 'offer'; id?: number } | null;
  onAccept: (o: Offer) => void;
  onReject: (o: Offer) => void;
  onRate: (o: Offer) => void;
  user: { id: number } | null;
}

function SellerView({ offers, settings, isRentalBlocked, getRentalConflict, onAccept, onReject, onRate, user }: SellerViewProps) {
  const now = useNow(1000);
  // group by product_id, each group sorted newest-first, groups ordered by their newest offer
  const grouped = useMemo(() => {
    const m: Record<number, Offer[]> = {};
    offers.forEach(o => { (m[o.product_id] = m[o.product_id] || []).push(o); });
    // sort offers within each group newest-first
    Object.values(m).forEach(arr => {
      const byTime = (a: Offer, b: Offer) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      const REJECTED = ['rejected', 'cancelled', 'missed'];
      const p = arr.filter(o => ['pending', 'negotiating'].includes(o.status)).sort(byTime);
      const r = arr.filter(o => REJECTED.includes(o.status)).sort(byTime);
      const a = arr.filter(o => o.status === 'accepted').sort(byTime);
      arr.splice(0, arr.length, ...p, ...r, ...a);
    });
    return m;
  }, [offers]);

  // sort product groups by their most important status first, then newest offer
  const groupEntries = useMemo(() =>
    Object.entries(grouped).sort(([, a], [, b]) => {
      const getPriority = (status: string) => {
        if (['pending', 'negotiating'].includes(status)) return 3;
        if (REJECTED_STATUSES.includes(status)) return 2;
        if (status === 'accepted') return 1;
        return 0;
      };

      const pA = getPriority(a[0].status);
      const pB = getPriority(b[0].status);

      if (pB !== pA) return pB - pA;
      return new Date(b[0].created_at).getTime() - new Date(a[0].created_at).getTime();
    }), [grouped]);

  return (
    <>
      {groupEntries.map(([pid, productOffers]) => {
        const first = productOffers[0];

        // per-group sold & accepted rental ranges (matching PHP logic exactly)
        const isGroupSold = productOffers.some(o => o.status === 'accepted' && (o.offer_type ?? o.listing_type) === 'sell');
        const acceptedRentalRanges = productOffers
          .filter(o => o.status === 'accepted' && (o.offer_type ?? o.listing_type) === 'rent' && o.rental_start_date && o.rental_end_date)
          .map(o => ({
            start: toDateVal(o.rental_start_date!),
            end: toDateVal(o.rental_end_date!),
            id: o.id
          }));

        return (
          <div key={pid} className="product-group">
            {/* Product header */}
            <div className="product-header">
              {first.product_image
                ? <img src={getImageUrl(first.product_image)} className="product-thumb" alt={first.product_title} />
                : <div className="product-thumb d-flex align-items-center justify-content-center bg-light"><i className="bi bi-image text-muted"></i></div>}
              <div>
                <div className="mb-1">
                  <small className="text-muted" style={{ fontSize: '0.72rem' }}>
                    <i className="bi bi-eye me-1"></i>{first.product_views ?? 0} Views
                  </small>
                </div>
                <h5 className="fw-bold mb-0">{first.product_title}</h5>
                <div className="d-flex align-items-center gap-2 mt-1">
                  <small className="text-muted"><i className="bi bi-hash"></i> ID: {first.product_number || `#${first.product_id}`}</small>
                  <span className={`badge badge-${first.listing_type} text-uppercase`} style={{ fontSize: '0.65rem' }}>
                    {first.listing_type}
                  </span>
                </div>
              </div>
            </div>

            {/* Offer rows */}
            <div className="offer-container">
              {productOffers.map(offer => {
                const isBlockedRental = isRentalBlocked?.(offer);

                // expiry logic: covers both backend-confirmed 'missed' and frontend-detected pending expiry
                let isExpired = false;
                let expiryDate: string | null = null;
                if (offer.status === 'pending' && offer.created_at) {
                  const offerTime = new Date(offer.created_at).getTime();
                  const expiryTime = offerTime + settings.acceptanceLimitDays * 86400000;

                  isExpired = now > expiryTime;
                  expiryDate = new Date(expiryTime).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
                }
                // Also consider backend-confirmed missed status
                if (offer.status === 'missed') {
                  isExpired = true;
                }

                const offeredPrice = offer.offered_price ?? offer.offer_price;
                const days = daysBetween(offer.rental_start_date, offer.rental_end_date);

                // display status (matching PHP logic)
                const displayStatus = (() => {
                  // Backend-confirmed missed status
                  if (offer.status === 'missed') return 'missed';
                  // Frontend-detected expiry on pending offers
                  if (offer.status === 'pending' && isExpired) return 'missed';
                  if (offer.status === 'pending' && isGroupSold && (offer.offer_type ?? offer.listing_type) === 'sell') return 'rejected';
                  if (offer.status === 'pending' && isBlockedRental) return 'rejected';
                  return offer.status;
                })();
                const statusLabel = (() => {
                  // Backend-confirmed missed status (most reliable)
                  if (offer.status === 'missed') return 'Missed';
                  // Frontend-detected expiry on pending offers
                  if (offer.status === 'pending' && isExpired) return 'Missed';
                  if (offer.status === 'pending' && isGroupSold && (offer.offer_type ?? offer.listing_type) === 'sell') return 'Sold Out';
                  if (offer.status === 'pending' && isBlockedRental) return 'Dates Booked';
                  if (offer.status === 'negotiating') return 'waiting';
                  return offer.status;
                })();

                // accepted offer windows — fall back to updated_at for legacy offers
                const effectiveAcceptedAt = offer.accepted_at || (offer.status === 'accepted' ? offer.updated_at : undefined);
                const acceptedTs = effectiveAcceptedAt ? new Date(effectiveAcceptedAt).getTime() : 0;
                const windowMs = settings.rejectionWindowHours * 3600000;
                const canRejectByTime = offer.status === 'accepted' && acceptedTs > 0 && now < acceptedTs + windowMs;
                const canRejectByPickup = offer.status === 'accepted' && (offer.offer_type ?? offer.listing_type) === 'rent' && offer.rental_start_date
                  ? now < new Date(offer.rental_start_date).getTime() - windowMs : false;
                const isProcessed = !!offer.linked_order_status && ['paid', 'for_delivery', 'dispatched', 'delivered', 'completed'].includes(offer.linked_order_status);
                const canRate = offer.status === 'accepted' && !Number(offer.seller_rated_buyer) && (acceptedTs === 0 || now < acceptedTs + settings.ratingPeriod * 86400000);

                return (
                  <div key={offer.id} className={`offer-row${offer.status === 'rejected' ? ' opacity-50' : ''}`}>

                    {/* ── buyer info column ── */}
                    <div className="buyer-info d-flex flex-column align-items-start" style={{ minWidth: 170 }}>
                      <div className="d-flex align-items-center mb-2">
                        <div style={{
                          width: 50, height: 50, borderRadius: '50%',
                          border: '2px solid #ffc63a', display: 'flex',
                          alignItems: 'center', justifyContent: 'center',
                          fontWeight: 'bold', color: '#ffc63a', fontSize: '1.4rem',
                          background: '#fff', flexShrink: 0, marginRight: 12
                        }}>
                          {(offer.buyer_name || 'B').charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="fw-bold fs-6 text-dark">{offer.buyer_name || '—'}</div>
                          {offer.buyer_rating_count !== undefined && (
                            <div className="d-flex align-items-center gap-1 text-xs" style={{ color: '#FFC107' }}>
                              <i className="bi bi-star-fill"></i>
                              <span className="fw-bold">{Number(offer.buyer_rating_count) > 0 ? offer.buyer_rating_count : '0'}</span>
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="buyer-contact-info border-top pt-2 w-100">
                        <div className="buyer-contact-item"><i className="bi bi-telephone text-primary"></i><span>{offer.buyer_mobile || 'N/A'}</span></div>
                        <div className="buyer-contact-item"><i className="bi bi-envelope text-primary"></i><span className="text-truncate" style={{ maxWidth: 180, display: 'block' }}>{offer.buyer_email || 'N/A'}</span></div>
                        <div className="buyer-contact-item mt-2">
                          <i className="bi bi-geo-alt text-danger"></i>
                          <span style={{ fontSize: '0.78rem', lineHeight: '1.2', display: 'block' }}>
                            {/* {offer.delivery_address && <>{offer.delivery_address}<br /></>} */}
                            {offer.delivery_city || 'N/A'}, {offer.delivery_state || ''} {offer.delivery_pin_code}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* ── offer details column ── */}
                    <div className="offer-details flex-grow-1">

                      {/* price + status */}
                      <div className="price-container mb-3">
                        <div className="d-flex align-items-center gap-2 mb-1">
                          <small className="text-muted fw-bold" style={{ fontSize: '0.7rem', letterSpacing: '0.5px' }}>OFFERED PRICE</small>
                          <span className={`status-pill status-${displayStatus}`}>{statusLabel}</span>
                        </div>
                        <span className="price-tag fs-5">₹{Number(offeredPrice).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                      </div>

                      {/* rental info box */}
                      {(offer.offer_type ?? offer.listing_type) === 'rent' && offer.rental_start_date && (
                        <div className="rental-info-box bg-light p-3 rounded-3 mb-3 border">
                          <div className="d-flex justify-content-between small mb-1">
                            <span className="text-muted">Product Rental:</span>
                            <span className="fw-bold text-dark">₹{Number(offer.product_rental_cost ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}/day</span>
                          </div>
                          <div className="d-flex justify-content-between small mb-2">
                            <span className="text-muted">Security Deposit:</span>
                            <span className="fw-bold text-dark">₹{Number(offer.deposit_amount ?? offer.product_rental_deposit ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                          </div>
                          <div className="rental-dates border-top pt-2 small">
                            <i className="bi bi-calendar-range text-primary me-1"></i>
                            <strong>{fmtShort(offer.rental_start_date)}</strong>
                            {' - '}
                            <strong>{fmtFull(offer.rental_end_date)}</strong>
                            {days > 0 && <span className="badge bg-secondary ms-1">{days} days</span>}
                          </div>
                          {(() => {
                            const conflict = getRentalConflict?.(offer);
                            if (!conflict) return null;
                            return (
                              <div className="conflict-warning mt-2 w-100">
                                <i className="bi bi-exclamation-triangle-fill"></i> Booking Overlap Detected!
                                <div style={{ fontSize: '0.7rem', fontWeight: 'normal', marginTop: '2px' }}>
                                  Conflicts with: {fmtShort(conflict.start)} - {fmtShort(conflict.end)} ({conflict.source === 'order' ? 'Confirmed Booking' : `Accepted Offer #${conflict.id}`})
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      )}

                      {/* missed offer alert */}
                      {isExpired && (
                        <div className="alert alert-danger border-0 py-3 px-4 mb-3" style={{ background: '#fff5f5', borderRadius: 12 }}>
                          <div className="d-flex align-items-start gap-2">
                            <i className="bi bi-exclamation-triangle-fill text-danger mt-1" style={{ fontSize: '1.1rem' }}></i>
                            <div>
                              <div className="fw-bold text-dark mb-1" style={{ fontSize: '0.85rem' }}>Offer Missed</div>
                              <div className="text-dark" style={{ fontSize: '0.9rem', lineHeight: '1.4' }}>
                                This offer expired on {expiryDate}. You did not respond within the acceptance window.
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* message */}
                      {offer.message && (
                        <div className="alert alert-info  border-0 py-3 px-4 mb-3" style={{ background: '#e3f2fd', borderRadius: 12 }}>
                          <div className="d-flex align-items-center gap-2">
                            <i className="bi bi-chat-quote-fill text-primary mt-1" style={{ fontSize: '1.1rem' }}></i>
                            <div>
                              <div className="text-dark" style={{ fontSize: '0.9rem', lineHeight: '1.4' }}>{offer.message}</div>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Negotiation Timeline */}
                      {(() => {
                        const sortedHistory = [...(offer.history || [])].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
                        const steps = [
                          ...sortedHistory.filter(h => h.action !== 'initial_offer').map(h => ({
                            label: historyLabel(h.action),
                            date: fmtDateTime(h.created_at) + (h.new_start_date && h.new_end_date ? ` • ${fmtShort(h.new_start_date)} – ${fmtShort(h.new_end_date)}` : ''),
                            icon: historyIcon(h.action),
                          })),
                          { label: 'Offer Initiated', date: fmtDateTime(offer.created_at), icon: 'fa-solid fa-tag' },
                        ];
                        return (
                          <div style={{ borderRadius: 12, marginTop: '1rem', }}>
                            <div style={{ fontWeight: 600, color: '#1F2937', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.88rem' }}>
                              <i className="fa-solid fa-clock-rotate-left" style={{ color: '#D7B467' }}></i> Date/Time Logs
                            </div>
                            {steps.map((step, idx) => (
                              <div key={idx} style={{ display: 'flex', gap: '0.75rem' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0 }}>
                                  <div style={{ width: 28, height: 28, background: '#D7B467', color: '#fff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 13 }}>
                                    {idx + 1}
                                  </div>
                                  {idx < steps.length - 1 && <div style={{ width: 2, flex: 1, background: '#e5e7eb', minHeight: 22, marginTop: 4, marginBottom: 4 }} />}
                                </div>
                                <div style={{ paddingBottom: idx < steps.length - 1 ? '1rem' : 0 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                    <span style={{ fontWeight: 600, fontSize: '0.82rem', color: '#1F2937' }}>{step.label}</span>
                                  </div>
                                  <div style={{ fontSize: '0.72rem', color: '#6B7280', marginTop: 2 }}>{step.date}</div>
                                </div>
                              </div>
                            ))}
                          </div>
                        );
                      })()}
                    </div>

                    {/* ── offer actions column ── */}
                    <div className="offer-actions" style={{ minWidth: 120, textAlign: 'right' }}>
                      {offer.status === 'pending' && (
                        <>
                          {isExpired ? (
                            <div className="text-danger small fw-bold">
                              <i className="bi bi-clock-fill"></i> Offer Missed
                              <div className="text-muted" style={{ fontSize: '0.7rem', fontWeight: 'normal' }}>Acceptance period expired on {expiryDate}</div>
                            </div>
                          ) : (
                            <div className="d-flex flex-column align-items-end gap-2">
                              {isGroupSold && (offer.offer_type ?? offer.listing_type) === 'sell' && (
                                <div className="text-danger small fw-bold">
                                  <i className="bi bi-slash-circle-fill"></i> Already Sold
                                  <div className="text-muted" style={{ fontSize: '0.7rem', fontWeight: 'normal' }}>This product is sold to another buyer.</div>
                                </div>
                              )}
                              {isBlockedRental && (
                                <div className="text-danger small fw-bold">
                                  <i className="bi bi-calendar-x-fill"></i> Dates Booked
                                  <div className="text-muted" style={{ fontSize: '0.7rem', fontWeight: 'normal' }}>These dates overlap with an accepted booking.</div>
                                </div>
                              )}
                              {!isExpired && !isGroupSold && !isBlockedRental && (
                                <div className="seller-action-group">
                                  <button className="btn-accept" onClick={() => onAccept(offer)}>Accept</button>
                                  <button className="btn-reject" onClick={() => onReject(offer)}>Reject</button>
                                </div>
                              )}
                            </div>
                          )}
                        </>
                      )}

                      {offer.status === 'negotiating' && (
                        <span className="badge bg-info text-dark rounded-pill py-2 px-3">
                          <i className="bi bi-clock-history me-1"></i>Waiting for Buyer
                        </span>
                      )}

                      {offer.status === 'accepted' && (
                        <div className="d-flex flex-column align-items-end gap-1">
                          <div className="d-flex align-items-center gap-1">
                            {offer.linked_order_status && offer.linked_order_status !== 'pending' && (
                              <span className="badge bg-primary bg-opacity-10 text-primary border border-primary border-opacity-10 rounded-pill" style={{ fontSize: '0.65rem' }}>
                                <i className="bi bi-truck me-1"></i>{offer.linked_order_status.toUpperCase()}
                              </span>
                            )}

                          </div>
                          {/* Rejection window: hide once seller has rated (deal is done) or order is processed */}
                          {canRejectByTime && !isProcessed && !Number(offer.seller_rated_buyer) && !Number(offer.buyer_rated_seller) && effectiveAcceptedAt && (
                            <div className="d-flex flex-column align-items-end gap-1 mt-1">
                              <RejectionCountdown acceptedAt={effectiveAcceptedAt} windowHours={settings.rejectionWindowHours} />
                              <button
                                className="btn btn-sm btn-outline-danger rounded-pill px-3"
                                style={{ fontSize: '0.78rem', fontWeight: 700 }}
                                onClick={() => onReject(offer)}
                              >
                                <i className="bi bi-x-circle me-1"></i>Retract Acceptance
                              </button>
                            </div>
                          )}
                          {canRate ? (
                            <button className="btn-yellow btn-sm mt-2 rounded-pill px-3" style={{ fontSize: '0.8rem' }} onClick={() => onRate(offer)}>
                              <i className="bi bi-star-fill me-1"></i>Rate Buyer
                            </button>
                          ) : Number(offer.seller_rated_buyer) === 1 ? (
                            <span className="badge bg-light text-success border py-2 px-3 rounded-pill fw-bold mt-2" style={{ display: 'inline-flex', alignItems: 'center', fontSize: '0.78rem' }}>
                              <i className="bi bi-check-circle-fill me-1"></i> Rated
                            </span>
                          ) : null}
                        </div>
                      )}

                      {offer.status === 'rejected' && (
                        <i className="bi bi-dash-circle text-muted fs-4" title="Rejected"></i>
                      )}


                    </div>

                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </>
  );
}

/* ═══════════════════════════════════════════════════════════════
   BUYER VIEW  —  luxury cards, matches my_offers.php
═══════════════════════════════════════════════════════════════ */

interface BuyerViewProps {
  offers: Offer[];
  settings: { acceptanceLimitDays: number; ratingPeriod: number; rejectionWindowHours: number; minRentalDays: number };
  role?: string;
  isRentalConflict: (o: Offer) => boolean;
  getRentalConflict: (o: Offer) => { start: string; end: string; source: 'order' | 'offer'; id?: number } | null;
  isSoldOut: (o: Offer) => boolean;
  onAccept?: (o: Offer) => void;
  onReject?: (o: Offer) => void;
  onCancel: (o: Offer) => void;
  onRate: (o: Offer) => void;
  onUpdateDates: (o: Offer) => void;
  onAcceptDates: (o: Offer) => void;
}

function BuyerView({ offers, settings, role, isRentalConflict, getRentalConflict, isSoldOut, onAccept, onReject, onCancel, onRate, onUpdateDates, onAcceptDates }: BuyerViewProps) {
  const now = useNow(1000);
  const isAdmin = role === 'admin' || role === 'super_admin';
  return (
    <>
      {offers.map(o => {
        const offeredPrice = o.offered_price ?? o.offer_price;
        const days = daysBetween(o.rental_start_date, o.rental_end_date);
        const conflict = isRentalConflict?.(o);
        const soldOut = isSoldOut?.(o);
        const acceptedTs = o.accepted_at ? new Date(o.accepted_at).getTime() : 0;
        const ratingExpiryTs = acceptedTs + settings.ratingPeriod * 86400000;
        const canRate = o.status === 'accepted' && !Number(o.buyer_rated_seller) && acceptedTs > 0 && now < ratingExpiryTs;

        // expiry logic — covers both backend-confirmed 'missed' and frontend-detected pending expiry
        const offerTime = o.created_at ? new Date(o.created_at).getTime() : now;
        const expiryTime = offerTime + settings.acceptanceLimitDays * 86400000;
        // isExpired is true when: backend set status to 'missed' OR offer is pending and time window passed
        const isExpired = o.status === 'missed' || (o.status === 'pending' && now > expiryTime);
        // expiryDate: for backend-missed offers we may not know exact expiry so compute from creation + limit
        const expiryDate = new Date(expiryTime).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

        const isProductSold = Number((o as any).is_product_sold ?? 0) > 0;
        const isRentalBlocked = Number((o as any).is_rental_blocked ?? 0) > 0;

        const statusLabel = (() => {
          // Backend-confirmed missed (most reliable)
          if (o.status === 'missed') return 'Missed';
          // Frontend-detected expiry on a still-pending offer
          if (o.status === 'pending' && isExpired) return 'Missed';
          if (o.status === 'pending' && isProductSold && (o.offer_type ?? o.listing_type) === 'sell') return 'Sold Out';
          if (o.status === 'pending' && isRentalBlocked) return 'Dates Booked';
          if (o.status === 'negotiating') return 'Action Required';
          if (o.status === 'accepted') return 'Accepted';
          if (o.status === 'rejected') return 'Rejected';
          if (o.status === 'cancelled') return 'Cancelled';
          // fallback capitalise
          return o.status.charAt(0).toUpperCase() + o.status.slice(1);
        })();

        const displayStatus = (() => {
          if (o.status === 'missed') return 'missed';
          if (o.status === 'pending' && isExpired) return 'missed';
          if (o.status === 'cancelled') return 'rejected';
          return o.status;
        })();

        const offerType = o.offer_type || o.listing_type || 'buy';

        const sellerName = o.seller_name || 'Seller';
        const avatarLetter = sellerName.charAt(0).toUpperCase();
        const sellerRating = o.seller_rating_avg !== undefined && o.seller_rating_avg !== null && Number(o.seller_rating_avg) > 0
          ? Number(o.seller_rating_avg).toFixed(1)
          : '0';
        const sellerAddress = [o.dispatch_city, o.dispatch_state, o.dispatch_pin_code].filter(Boolean).join(', ');

        const startFormatted = o.rental_start_date ? new Date(o.rental_start_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : '';
        const endFormatted = o.rental_end_date ? new Date(o.rental_end_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '';

        return (
          <div key={o.id} className="luxury-item-card shadow-sm luxury-item-card-grid">

            {/* LEFT COLUMN — Seller Profile Details */}
            <div className="w-full responsive-border">
              {/* Product Image */}
              <img
                src={getImageUrl(o.product_image) || 'https://images.unsplash.com/photo-1523381210434-271e8be1f52b?w=120&h=120&fit=crop'}
                alt={o.product_title || 'Product'}
                onError={(e) => { (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1523381210434-271e8be1f52b?w=120&h=120&fit=crop'; }}
                style={{ width: '100%', height: 260, objectFit: 'cover', borderRadius: 12, marginBottom: 20 }}
              />
              <div className="d-flex align-items-center mb-3">
                <div style={{
                  width: 50, height: 50, borderRadius: '50%',
                  border: '2px solid #ffc63a', display: 'flex',
                  alignItems: 'center', justifyContent: 'center',
                  fontWeight: 'bold', color: '#ffc63a', fontSize: '1.4rem',
                  background: '#fff', flexShrink: 0, marginRight: 12
                }}>
                  {avatarLetter}
                </div>
                <div>
                  <div className="fw-bold fs-6 text-dark">{sellerName}</div>
                  {o.seller_rating_count !== undefined && (
                    <div className="d-flex align-items-center gap-1 text-xs" style={{ color: '#FFC107' }}>
                      <i className="bi bi-star-fill"></i>
                      <span className="fw-bold">{Number(o.seller_rating_count) > 0 ? o.seller_rating_count : '0'}</span>
                    </div>
                  )}
                </div>
              </div>


              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: '0.85rem', color: '#555' }}>
                {o.seller_mobile && (
                  <div className="d-flex align-items-center gap-2">
                    <i className="bi bi-telephone text-primary" style={{ fontSize: '1rem', color: '#0d6efd' }}></i>
                    <span>{o.seller_mobile}</span>
                  </div>
                )}
                {o.seller_email && (
                  <div className="d-flex align-items-center gap-2" style={{ wordBreak: 'break-all' }}>
                    <i className="bi bi-envelope text-primary" style={{ fontSize: '1rem', color: '#0d6efd' }}></i>
                    <span>{o.seller_email}</span>
                  </div>
                )}
                {sellerAddress && (
                  <div className="d-flex align-items-start gap-2">
                    <i className="bi bi-geo-alt text-danger" style={{ fontSize: '1.1rem', color: '#dc3545', marginTop: 1 }}></i>
                    <span>{sellerAddress}</span>
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT COLUMN — Offer Price, Box, Logs, and Buttons */}
            <div className="">
              {/* Top Bar inside Right Pane */}
              <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
                <div>
                  <div className="d-flex align-items-center gap-2">
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#aaa', textTransform: 'uppercase', letterSpacing: '0.5px' }}>OFFERED PRICE</span>
                    <span className="status-pill" style={pillStyles[displayStatus] || pillStyles.pending}>
                      {statusLabel}
                    </span>
                  </div>
                  <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#ffc63a', marginTop: 4 }}>
                    ₹{Number(offeredPrice).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                  <div className="mt-2">
                    <h6 className="fw-bold mb-0 text-dark" style={{ fontSize: '1rem' }}>{o.product_title}</h6>
                    <div className="d-flex flex-wrap gap-2 align-items-center mt-1">
                      <small className="text-muted">#REF-{o.id} &bull; {offerType.charAt(0).toUpperCase() + offerType.slice(1)}</small>
                      {isAdmin && (
                        <>
                          <span className="badge bg-light text-dark border fw-bold" style={{ fontSize: '0.65rem' }}>
                            Buyer: {o.buyer_name || 'N/A'}
                          </span>
                          <span className="badge bg-light text-dark border fw-bold" style={{ fontSize: '0.65rem' }}>
                            Seller: {o.seller_name || 'N/A'}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* missed/expired offer alert */}
                {(isExpired || o.status === 'missed') && (
                  <div className="alert border-0 py-3 px-4 mb-3" style={{ background: '#fff5f5', borderRadius: 12, border: '1px solid #ffd0d0' }}>
                    <div className="d-flex align-items-start gap-2">
                      <i className="bi bi-clock-history" style={{ fontSize: '1.2rem', color: '#d63031', marginTop: 2 }}></i>
                      <div>
                        <div className="fw-bold mb-1" style={{ fontSize: '0.88rem', color: '#d63031' }}>
                          ⏰ Offer Expired — No Response from Seller
                        </div>
                        <div style={{ fontSize: '0.85rem', color: '#555', lineHeight: '1.5' }}>
                          {o.status === 'missed'
                            ? `This offer was marked as missed by the system. The seller did not respond within the allowed window (deadline: ${expiryDate}).`
                            : `This offer expired on ${expiryDate}. The seller did not respond within the acceptance window.`
                          }
                        </div>
                        <div className="mt-2" style={{ fontSize: '0.78rem', color: '#888' }}>
                          You can browse the marketplace to find similar items and make a new offer.
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Action Buttons styled like Accept/Reject */}
                <div className="d-flex gap-2 align-items-center flex-wrap">
                  {isAdmin && o.status === 'pending' && !isExpired && !isProductSold && !isRentalBlocked && (
                    <>
                      <button
                        className="btn px-4 py-2 rounded-pill fw-bold text-white"
                        style={{ background: '#ffc63a', border: 'none', fontSize: '0.82rem' }}
                        onClick={() => onAccept?.(o)}
                      >
                        Accept
                      </button>
                      <button
                        className="btn btn-outline-secondary px-4 py-2 rounded-pill fw-bold"
                        style={{ fontSize: '0.82rem' }}
                        onClick={() => onReject?.(o)}
                      >
                        Reject
                      </button>
                    </>
                  )}
                  {isAdmin && o.status === 'pending' && isExpired && (
                    <div className="text-danger small fw-bold">
                      <i className="bi bi-clock-fill"></i> Offer Missed
                      <div className="text-muted" style={{ fontSize: '0.7rem', fontWeight: 'normal' }}>Acceptance period expired on {expiryDate}</div>
                    </div>
                  )}
                  {isAdmin && o.status === 'pending' && isProductSold && (o.offer_type ?? o.listing_type) === 'sell' && (
                    <div className="text-danger small fw-bold">
                      <i className="bi bi-slash-circle-fill"></i> Already Sold
                      <div className="text-muted" style={{ fontSize: '0.7rem', fontWeight: 'normal' }}>This product is sold to another buyer.</div>
                    </div>
                  )}
                  {isAdmin && o.status === 'pending' && isRentalBlocked && (
                    <div className="text-danger small fw-bold">
                      <i className="bi bi-calendar-x-fill"></i> Dates Booked
                      <div className="text-muted" style={{ fontSize: '0.7rem', fontWeight: 'normal' }}>These dates overlap with an accepted booking.</div>
                    </div>
                  )}
                  {o.status === 'negotiating' && (
                    <>
                      <button
                        className="btn px-4 py-2 rounded-pill fw-bold text-white"
                        style={{ background: '#ffc63a', border: 'none', fontSize: '0.82rem' }}
                        onClick={() => onAcceptDates?.(o)}
                      >
                        Accept Dates
                      </button>
                      <button
                        className="btn btn-outline-secondary px-4 py-2 rounded-pill fw-bold"
                        style={{ fontSize: '0.82rem' }}
                        onClick={() => onCancel?.(o)}
                      >
                        Decline
                      </button>
                    </>
                  )}
                  {(o.status === 'pending' || o.status === 'rejected' || o.status === 'negotiating') && !isAdmin && !isExpired && (
                    <>
                      {o.status === 'rejected' ? (
                        <button
                          className="btn px-4 py-2 rounded-pill fw-bold text-white"
                          style={{ background: '#ffc63a', border: 'none', fontSize: '0.82rem' }}
                          onClick={() => onUpdateDates?.(o)}
                        >
                          Make Offer
                        </button>
                      ) : (o.offer_type ?? o.listing_type) === 'rent' && (
                        <button
                          className="btn btn-outline-primary px-3 py-2 rounded-pill fw-bold"
                          style={{ fontSize: '0.82rem' }}
                          onClick={() => onUpdateDates?.(o)}
                        >
                          Change Dates
                        </button>
                      )}
                      <button
                        className="btn btn-outline-secondary px-4 py-2 rounded-pill fw-bold"
                        style={{ fontSize: '0.82rem' }}
                        onClick={() => onCancel?.(o)}
                      >
                        {o.status === 'rejected' ? 'Cancel Offer' : 'Cancel Offer'}
                      </button>
                    </>
                  )}
                  {canRate && !isAdmin && (
                    <button
                      className="btn px-4 py-2 rounded-pill fw-bold text-white"
                      style={{ background: '#ffc63a', border: 'none', fontSize: '0.82rem' }}
                      onClick={() => onRate?.(o)}
                    >
                      <i className="bi bi-star-fill me-1"></i> Rate Seller
                    </button>
                  )}
                  {o.status === 'accepted' && Number(o.buyer_rated_seller) === 1 && !isAdmin && (
                    <span className="badge bg-light text-success border py-2 px-3 rounded-pill fw-bold" style={{ display: 'inline-flex', alignItems: 'center', fontSize: '0.78rem' }}>
                      <i className="bi bi-check-circle-fill me-1"></i> Rated
                    </span>
                  )}
                  <a
                    href={`/buyer/product/${o.product_id}`}
                    className="btn btn-outline-secondary px-4 py-2 rounded-pill fw-bold"
                    style={{ fontSize: '0.82rem' }}
                  >
                    View Item
                  </a>
                </div>
              </div>

              {/* Rent Info Box */}
              {offerType === 'rent' && o.rental_start_date && (
                <div style={{
                  border: '1px solid #e9ecef', background: '#f8f9fa',
                  borderRadius: 16, padding: '16px 20px', marginBottom: 20
                }}>
                  <div className="d-flex justify-content-between align-items-center py-1">
                    <span className="text-muted" style={{ fontSize: '0.9rem' }}>Product Rental:</span>
                    <span className="fw-bold text-dark" style={{ fontSize: '0.95rem' }}>₹{Number(o.product_rental_cost ?? o.rental_cost ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}/day</span>
                  </div>
                  <div className="d-flex justify-content-between align-items-center py-1">
                    <span className="text-muted" style={{ fontSize: '0.9rem' }}>Security Deposit:</span>
                    <span className="fw-bold text-dark" style={{ fontSize: '0.95rem' }}>₹{Number(o.deposit_amount ?? o.product_rental_deposit ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <hr style={{ margin: '12px 0', borderColor: '#e9ecef' }} />
                  <div className="d-flex align-items-center flex-wrap gap-2 text-dark font-medium" style={{ fontSize: '0.9rem' }}>
                    <i className="bi bi-calendar3 text-primary me-1" style={{ fontSize: '1rem', color: '#0d6efd' }}></i>
                    <span className="fw-semibold">{fmtShort(o.rental_start_date)} - {fmtFull(o.rental_end_date)}</span>
                    <span className="badge text-white px-3 py-1.5 rounded-pill" style={{ background: '#6c757d', fontSize: '0.75rem', fontWeight: 600 }}>{days} days</span>
                  </div>
                </div>
              )}

              {/* Message & Alerts */}
              {o.status === 'negotiating' && o.message && (
                <div className="alert alert-info py-2 px-3 mt-2 rounded-3 border-0 small mb-3">
                  <i className="bi bi-info-circle-fill me-2"></i>
                  <strong>Action Required:</strong> {o.message}
                </div>
              )}
              {o.message && o.status !== 'negotiating' && (
                <p className="mb-3 small text-muted fst-italic">
                  <i className="bi bi-chat-left-dots me-1"></i>
                  {o.message}
                </p>
              )}
              {o.seller_remarks && o.status !== 'pending' && (
                <div className="mb-3 p-2 rounded-3 border-start border-4 border-warning bg-warning-subtle small text-dark fw-medium">
                  <i className="bi bi-reply-fill me-1"></i>
                  Seller: {o.seller_remarks}
                </div>
              )}

              {/* Conflict Alert */}
              {conflict && (
                <div className="conflict-alert mb-3">
                  <i className="bi bi-exclamation-triangle-fill" style={{ fontSize: '1.2rem' }}></i>
                  <div>
                    {(() => {
                      const c = getRentalConflict?.(o);
                      if (!c) return null;
                      return `Rental Conflict: These dates overlap with an existing booking (${fmtShort(c.start)} - ${fmtShort(c.end)} ${c.source === 'offer' ? `#${c.id}` : ''}).`;
                    })()}
                    <br />
                    <small style={{ fontWeight: 400, opacity: 0.75 }}>
                      Please select different dates to proceed.
                    </small>
                  </div>
                </div>
              )}
              {soldOut && o.status === 'pending' && (
                <div className="conflict-alert mb-3">
                  <i className="bi bi-slash-circle-fill" style={{ fontSize: '1.2rem' }}></i>
                  <div>This product has been sold to another buyer.</div>
                </div>
              )}

              {/* Logs Section */}
              {(() => {
                const sortedHistory = [...(o.history || [])].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
                const steps = [
                  ...sortedHistory.map(h => ({
                    label: historyLabel(h.action),
                    date: fmtDateTime(h.created_at) + (h.new_start_date && h.new_end_date ? ` • ${fmtShort(h.new_start_date)} – ${fmtShort(h.new_end_date)}` : ''),
                    icon: historyIcon(h.action),
                  })),
                  {
                    label: 'Offer Initiated',
                    date: fmtDateTime(o.created_at),
                    icon: 'fa-solid fa-tag',
                  },
                ];
                return (
                  <div style={{ background: '', padding: '0 8px', marginTop: '1rem' }}>
                    <div style={{ fontWeight: 600, color: '#1F2937', marginBottom: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.88rem' }}>
                      <i className="bi bi-clock-history" style={{ color: '#D7B467', fontSize: '1.1rem' }}></i> Date/Time Logs
                    </div>
                    {steps.map((step, idx) => (
                      <div key={idx} style={{ display: 'flex', gap: '0.75rem' }}>
                        {/* number + line */}
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0 }}>
                          <div style={{
                            width: 28, height: 28, background: '#D7B467', color: '#fff',
                            borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontWeight: 700, fontSize: 13,
                          }}>
                            {idx + 1}
                          </div>
                          {idx < steps.length - 1 && (
                            <div style={{ width: 2, flex: 1, background: '#ccc', minHeight: 22, marginTop: 3 }} />
                          )}
                        </div>
                        {/* content */}
                        <div style={{ paddingBottom: idx < steps.length - 1 ? '0.85rem' : 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            <span style={{ fontWeight: 600, fontSize: '0.82rem', color: '#1F2937' }}>{step.label}</span>
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#6B7280', marginTop: 2 }}>{step.date}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}

            </div>

          </div>
        );
      })}
    </>
  );
}