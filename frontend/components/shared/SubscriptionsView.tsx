'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { useAuth } from '@/lib/auth-context';
import PageHeader from './PageHeader';
import { api } from '@/lib/api';
// Gemini-F5_2026-12-15
import { trackEvent } from '@/lib/analytics';

interface Plan { id: number; name: string; user_type?: string; plan_type: string; limit_value: number; duration_hours: number; price: string; base_price?: string; features?: string; is_featured?: number | string; is_most_selected?: number | string; }
interface ActiveSub { plan_name: string; plan_type: string; plan_user_type?: string; limit_value: number; price: string; starts_at: string; expires_at: string; usage_count: number; duration_hours: number; }

const CountdownTimer = ({ expiryDate }: { expiryDate: string }) => {
  const [timeLeft, setTimeLeft] = useState('...');
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
    if (!expiryDate) return;

    const interval = setInterval(() => {
      const now = new Date().getTime();
      // Normalize date string for Safari/Firefox compatibility (YYYY-MM-DD HH:MM:SS -> YYYY-MM-DDTHH:MM:SS)
      const targetStr = expiryDate.includes('T') ? expiryDate : expiryDate.replace(' ', 'T');
      const target = new Date(targetStr).getTime();

      if (isNaN(target)) {
        setTimeLeft('Invalid Date');
        clearInterval(interval);
        return;
      }

      const distance = target - now;

      if (distance <= 0) {
        setTimeLeft('EXPIRED');
        clearInterval(interval);
        return;
      }

      const h = Math.floor(distance / (1000 * 60 * 60));
      const m = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
      const s = Math.floor((distance % (1000 * 60)) / 1000);

      setTimeLeft(`${h}:${m < 10 ? '0' + m : m}:${s < 10 ? '0' + s : s}`);
    }, 1000);

    return () => clearInterval(interval);
  }, [expiryDate]);

  if (!isClient) return <span>...</span>;
  return <span style={{ fontFamily: 'monospace', fontWeight: 900 }}>{timeLeft}</span>;
};
interface HistoryItem { plan_name: string; plan_type: string; price: string; starts_at: string; expires_at: string; is_active: number; }
interface SubData { plans: Plan[]; active: ActiveSub | null; active_seller?: ActiveSub | null; active_buyer?: ActiveSub | null; history: HistoryItem[]; unlock_card?: Record<string, string>; }

interface ChargeItem { name: string; type: 'percentage' | 'fixed'; value: number; amount: number; }
interface CheckoutData {
  plan: Plan;
  user: { name: string; email: string; mobile: string; address: string };
  charge_breakdown: ChargeItem[];
  total_charges: number;
  referral_discount: number;
  referral_min_purchase?: number;
  total_referral_balance?: number;
  total: number;
}

interface Props { role: string; userType: string; }

export default function SubscriptionsView({ role, userType }: Props) {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [data, setData] = useState<SubData | null>(null);
  const [loading, setLoading] = useState(true);
  const [flashMsg, setFlashMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [sIdx, setSIdx] = useState(0);
  const [sAnim, setSAnim] = useState(true);
  const [bIdx, setBIdx] = useState(0);
  const [bAnim, setBAnim] = useState(true);
  const [visibleCount, setVisibleCount] = useState(3);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 768) {
        setVisibleCount(1);
      } else if (window.innerWidth < 992) {
        setVisibleCount(2);
      } else {
        setVisibleCount(3);
      }
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const VISIBLE = visibleCount;

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutData, setCheckoutData] = useState<CheckoutData | null>(null);
  const [couponCode, setCouponCode] = useState('');
  const [couponMsg, setCouponMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [paying, setPaying] = useState(false);
  const [couponLoading, setCouponLoading] = useState(false);
  const [useReferral, setUseReferral] = useState(true);

  // Management states
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [togglingMsId, setTogglingMsId] = useState<number | null>(null);
  const isSuperAdmin = ['super_admin', 'superadmin', 'admin'].includes(role.toLowerCase()) || ['super_admin', 'superadmin', 'admin'].includes(user?.role?.toLowerCase() || '');
  const isActuallySuper = ['super_admin', 'superadmin'].includes(role.toLowerCase()) || ['super_admin', 'superadmin'].includes(user?.role?.toLowerCase() || '');

  const sellerPlans = (data?.plans || []).filter(p => p.user_type === 'seller');
  const buyerPlans = (data?.plans || []).filter(p => p.user_type === 'buyer');

  const loopSeller = sellerPlans.length > VISIBLE ? [...sellerPlans, ...sellerPlans.slice(0, VISIBLE - 1)] : sellerPlans;
  const loopBuyer = buyerPlans.length > VISIBLE ? [...buyerPlans, ...buyerPlans.slice(0, VISIBLE - 1)] : buyerPlans;

  const toggleFeatured = async (plan: Plan) => {
    setTogglingId(plan.id);
    const res = await api.post(`/shared/admin-subscription-plans/${plan.id}/toggle-featured`, {});
    setTogglingId(null);
    if (res.success) {
      const r = await api.get<SubData>(`/${role}/subscriptions/${userType}`);
      if (r.success && r.data) setData(r.data);
    }
  };

  const toggleMostSelected = async (plan: Plan) => {
    setTogglingMsId(plan.id);
    const res = await api.post(`/shared/admin-subscription-plans/${plan.id}/toggle-most-selected`, {});
    setTogglingMsId(null);
    if (res.success) {
      const r = await api.get<SubData>(`/${role}/subscriptions/${userType}`);
      if (r.success && r.data) setData(r.data);
    }
  };

  useEffect(() => {
    const success = searchParams.get('success');
    const error = searchParams.get('error');
    if (success) setFlashMsg({ text: decodeURIComponent(success), ok: true });
    if (error) setFlashMsg({ text: decodeURIComponent(error), ok: false });

    api.get<SubData>(`/${role}/subscriptions/${userType}`).then((r) => {
      if (r.success && r.data) setData(r.data);
      setLoading(false);
    });
  }, [role, userType, searchParams]);

  useEffect(() => {
    if (sellerPlans.length <= VISIBLE) return;
    const t = setInterval(() => setSIdx(i => i + 1), 4000);
    return () => clearInterval(t);
  }, [sellerPlans.length, VISIBLE]);
  useEffect(() => {
    if (sIdx >= sellerPlans.length) { const id = setTimeout(() => { setSAnim(false); setSIdx(0); }, 620); return () => clearTimeout(id); }
  }, [sIdx, sellerPlans.length]);
  useEffect(() => { if (!sAnim) { const id = setTimeout(() => setSAnim(true), 50); return () => clearTimeout(id); } }, [sAnim]);

  useEffect(() => {
    if (buyerPlans.length <= VISIBLE) return;
    const t = setInterval(() => setBIdx(i => i + 1), 4000);
    return () => clearInterval(t);
  }, [buyerPlans.length, VISIBLE]);
  useEffect(() => {
    if (bIdx >= buyerPlans.length) { const id = setTimeout(() => { setBAnim(false); setBIdx(0); }, 620); return () => clearTimeout(id); }
  }, [bIdx, buyerPlans.length]);
  useEffect(() => { if (!bAnim) { const id = setTimeout(() => setBAnim(true), 50); return () => clearTimeout(id); } }, [bAnim]);

  const openCheckout = async (plan: Plan) => {
    setSelectedPlan(plan);
    setCheckoutLoading(true);
    setCheckoutData(null);
    setCouponCode('');
    setCouponMsg(null);
    setCouponDiscount(0);
    setAppliedCoupon('');
    setUseReferral(true);

    const r = await api.get<CheckoutData>(`/${role}/plan-checkout-details/${plan.id}`);
    if (r.success && r.data) {
      setCheckoutData(r.data);

      // Auto-activate free plans (price = 0 and no platform charges)
      const basePrice = Number(r.data.plan?.price ?? 0);
      const totalCharges = r.data.total_charges ?? 0;
      const displayTotal = Math.max(0, basePrice + totalCharges);

      if (displayTotal === 0) {
        // Free plan - activate directly without payment
        setCheckoutLoading(false);
        const activateRes = await api.post(`/${role}/activate-free-plan/${plan.id}`, {});
        if (activateRes.success) {
          // Gemini-F5_2026-12-15 START
          trackEvent('purchase', {
            currency: 'INR',
            value: 0,
            transaction_id: `free_plan_${plan.id}_${Date.now()}`,
            purchase_type: `${role}_subscription_free`,
            plan_id: plan.id,
            plan_name: plan.name,
          });
          // Gemini-F5_2026-12-15 END
          setFlashMsg({ text: 'Plan activated successfully!', ok: true });
          // Reload data
          api.get<SubData>(`/${role}/subscriptions/${userType}`).then((res) => {
            if (res.success && res.data) setData(res.data);
          });
        } else {
          setFlashMsg({ text: activateRes.message || 'Failed to activate plan', ok: false });
        }
        return;
      }

      setModalOpen(true);
    } else {
      setFlashMsg({ text: r.message || 'Failed to load plan details', ok: false });
      setModalOpen(false);
    }
    setCheckoutLoading(false);
  };

  const closeModal = () => {
    if (paying) return;
    setModalOpen(false);
    setSelectedPlan(null);
    setCheckoutData(null);
  };

  const basePrice = Number(checkoutData?.plan?.price ?? 0);
  const totalCharges = checkoutData?.total_charges ?? 0;
  const appliedReferral = checkoutData?.referral_discount ?? 0;
  const referralDiscount = useReferral ? appliedReferral : 0;
  const isReferralCovered = useReferral && referralDiscount >= basePrice && basePrice > 0;
  const effectiveCouponDiscount = isReferralCovered ? 0 : couponDiscount;
  const rawTotal = basePrice + totalCharges - referralDiscount - effectiveCouponDiscount;
  const displayTotal = Math.max(0, rawTotal);

  const isReferralActive = useReferral && referralDiscount > 0;
  // Coupon is only disabled when referral fully covers the plan price (nothing left to discount)
  const isCouponDisabled = isReferralCovered || couponLoading || paying;

  const toggleReferral = () => {
    setUseReferral(prev => {
      const next = !prev;
      if (next) {
        // When switching referral ON, clear coupon only if referral will fully cover the price.
        // For partial referral, coupon can remain applied.
        const willCover = appliedReferral >= basePrice && basePrice > 0;
        if (willCover) {
          setAppliedCoupon('');
          setCouponDiscount(0);
          setCouponMsg(null);
        }
      }
      return next;
    });
  };

  const applyCoupon = useCallback(async () => {
    if (!couponCode.trim() || !selectedPlan || isCouponDisabled) return;
    setCouponLoading(true);
    setCouponMsg(null);
    const res = await api.post<{ discount: number }>(`/${role}/apply-coupon`, {
      code: couponCode.trim().toUpperCase(),
      plan_id: selectedPlan.id,
      use_referral: useReferral,
    });
    setCouponLoading(false);
    if (res.success && res.data) {
      setCouponDiscount(res.data.discount);
      setAppliedCoupon(couponCode.trim().toUpperCase());
      setCouponMsg({ text: res.message || 'Coupon applied!', ok: true });
    } else {
      setCouponDiscount(0);
      setAppliedCoupon('');
      setCouponMsg({ text: res.message || 'Invalid coupon', ok: false });
    }
  }, [couponCode, selectedPlan, role, useReferral, isCouponDisabled]);

  const processPayment = useCallback(async () => {
    if (!checkoutData || !selectedPlan) return;
    setPaying(true);
    const callbackUrl = `${window.location.origin}/${role}/payment-callback?id={id}`;
    const res = await api.post<{ redirect_url: string; merchant_order_id: string }>(`/${role}/initiate-payment`, {
      plan_id: selectedPlan.id,
      coupon_code: appliedCoupon,
      use_referral: useReferral,
      callback_url: callbackUrl,
    });
    if (res.success && res.data?.redirect_url) {
      // Gemini-F5_2026-12-15 START
      trackEvent('begin_checkout', {
        currency: 'INR',
        value: displayTotal,
        checkout_type: `${role}_subscription`,
        plan_id: selectedPlan.id,
        plan_name: selectedPlan.name,
        transaction_id: res.data.merchant_order_id,
        transport_type: 'beacon',
      });
      // Gemini-F5_2026-12-15 END
      window.location.href = res.data.redirect_url;
    } else {
      setFlashMsg({ text: res.message || 'Failed to initiate payment. Please try again.', ok: false });
      setPaying(false);
      setModalOpen(false);
    }
  }, [checkoutData, selectedPlan, appliedCoupon, role, useReferral, displayTotal]);

  if (loading) return (
    <DashboardLayout requiredRoles={[role, 'super_admin', 'admin']}>
      <div className="text-center py-5"><div className="spinner-border" style={{ color: '#ffc63a' }}></div></div>
    </DashboardLayout>
  );

  const hasActiveSub = !!data?.active;

  return (
    <DashboardLayout requiredRoles={[role, 'super_admin', 'admin']}>
      <style>{`
        .pay-modal-backdrop {
          position: fixed; inset: 0; background: rgba(0,0,0,.55);
          z-index: 1050; display: flex; align-items: center; justify-content: center;
          padding: 1rem; animation: fadeIn .18s ease;
        }
        .pay-modal {
          background: #fff; border-radius: 1.25rem;
          box-shadow: 0 24px 64px rgba(0,0,0,.18);
          width: 100%; max-width: 820px; max-height: 90vh;
          overflow-y: auto; animation: slideUp .2s ease;
        }
        .pay-modal-header {
          padding: 1.4rem 1.75rem 1rem;
          border-bottom: 1px solid #f0f0f0;
          display: flex; align-items: center; justify-content: space-between;
        }
        .pay-modal-body { padding: 1.5rem 1.75rem; }
        .price-row { display: flex; justify-content: space-between; margin-bottom: .6rem; font-size: .9rem; }
        .price-total {
          border-top: 1px dashed #dee2e6; margin-top: .9rem; padding-top: .9rem;
          font-size: 1.15rem; font-weight: 700;
          display: flex; justify-content: space-between;
        }
        .plan-chip {
          background: rgba(255,198,58,.15); color: #000;
          padding: .18rem .65rem; border-radius: 2rem;
          font-size: .78rem; font-weight: 600; display: inline-block;
        }
        .btn-pay {
          background: #ffc63a; color: #fff; border: none;
          border-radius: 10px; font-weight: 700; padding: .8rem 1.5rem;
          font-size: 1rem; transition: all .25s; width: 100%;
        }
        .btn-pay:disabled { opacity: .6; cursor: not-allowed; }
        .close-btn {
          background: none; border: none; font-size: 1.4rem;
          line-height: 1; cursor: pointer; color: #666; padding: .2rem .4rem;
          border-radius: 6px; transition: background .15s;
        }
        .gateway-logo {
          display: flex; align-items: center; gap: .5rem;
          font-size: .72rem; color: #888; justify-content: center; margin-top: .75rem;
        }
        .coupon-input { border-radius: 8px 0 0 8px !important; }
        .coupon-btn   { border-radius: 0 8px 8px 0 !important; }
        @keyframes fadeIn  { from { opacity: 0 } to { opacity: 1 } }
        @keyframes slideUp { from { transform: translateY(30px); opacity: 0 } to { transform: translateY(0); opacity: 1 } }
        .privilege-list li { display: flex; align-items: flex-start; gap: .5rem; margin-bottom: .55rem; font-size: .88rem; }
        
        .nav-btn {
          position: absolute; top: 50%; transform: translateY(-50%);
          width: 40px; height: 40px; border-radius: 50%;
          background: #fff; border: 1px solid #eee;
          display: flex; align-items: center; justify-content: center;
          cursor: pointer; z-index: 10; transition: all 0.2s;
          box-shadow: 0 4px 12px rgba(0,0,0,0.05);
        }
        .nav-btn.left { left: 8px; }
        .nav-btn.right { right: 8px; }
        .plan-arrow{position:absolute;top:50%;transform:translateY(-50%);width:44px;height:44px;border-radius:50%;background:#fff;border:1px solid #e5e7eb;display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:1rem;color:#374151;transition:all .2s;z-index:20;box-shadow:0 2px 8px rgba(0,0,0,.1)}
        .plan-arrow.left{left:8px}
        .plan-arrow.right{right:8px}

        .tier-basic{background:#fff;border-radius:1rem;padding:2.5rem;height:100%;width:100%;border:1px solid #e5e7eb;box-shadow: 0 10px 30px rgba(0,0,0,0.05);display:flex;flex-direction:column}
        .tier-standard{ background:#fff;border-radius:1rem;padding:2.5rem;height:100%;width:100%;display:flex;flex-direction:column;position:relative;overflow:hidden;transform:scale(1.03);z-index:10; border:1px solid #e5e7eb;box-shadow: 0 10px 30px rgba(0,0,0,0.05);}
        .tier-elite{background:#e7efe5;border-radius:1rem;padding:2.5rem;height:100%;width:100%;display:flex;flex-direction:column;position:relative;overflow:hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.05);}
        .tier-badge{position:absolute;top:0px;right:-5px;background:#d7b467;color:#ffff;padding:.4rem 1.2rem;border-bottom-left-radius:.75rem;font-size:.6rem;font-weight:900;text-transform:uppercase;letter-spacing:.15em}
        .tier-btn-basic{width:100%;padding:1rem;border-radius:9999px;background:#fdc003;color:#ffff;font-weight:700;font-size:.72rem;text-transform:uppercase;letter-spacing:.1em;cursor:pointer;transition:all .3s;margin-top:auto;border:none;display:flex;align-items:center;justify-content:center;position:relative}
        .tier-btn-standard{width:100%;padding:1rem;border-radius:9999px;background:#fdc003;color:#ffff;border:none;font-weight:900;font-size:.72rem;text-transform:uppercase;letter-spacing:.1em;cursor:pointer;transition:all .2s;margin-top:auto;display:flex;align-items:center;justify-content:center;position:relative}
        .tier-btn-elite{width:100%;padding:1rem;border-radius:9999px;background:#d7b467;color:#fff;border:none;font-weight:900;font-size:.72rem;text-transform:uppercase;letter-spacing:.1em;cursor:pointer;transition:all .3s;margin-top:auto;display:flex;align-items:center;justify-content:center;position:relative;text-align:center}
        .plan-price-block{display:flex;align-items:baseline;flex-wrap:wrap;gap:.25rem .5rem}
        .plan-price-main{font-size:3rem;font-weight:900;letter-spacing:-0.03em;line-height:1}
        .plan-price-strike{font-size:1.2rem;color:#999;text-decoration:line-through}
        @media(max-width:575px){
          .tier-basic,.tier-standard,.tier-elite{padding:1.25rem 1rem}
          .tier-standard{transform:none}
          .plan-price-block{flex-direction:column;align-items:flex-start;gap:.1rem}
          .plan-price-main{font-size:1.75rem}
          .plan-price-strike{font-size:.9rem}
          .plan-card-name{font-size:1.2rem !important;white-space:normal;word-break:break-word}
          .plan-hd-section{margin-bottom:1.25rem !important}
          .plan-price-section{margin-bottom:1.25rem !important}
          .plan-feat-list{gap:.85rem !important;margin-bottom:1.5rem !important}
          .plan-feat-item{gap:.5rem !important;align-items:flex-start !important}
          .plan-feat-item .material-symbols-outlined{font-size:1.1rem !important;margin-top:.1rem}
          .plan-feat-item span:last-child{font-size:.82rem !important;line-height:1.4}
        }
        
        .bento-grid{display:grid;grid-template-columns:1fr;gap:2rem;margin-bottom:2rem}
        @media(min-width:992px){.bento-grid{grid-template-columns:repeat(12,1fr)}}
        .bento-col-8{grid-column:span 1}
        .bento-col-4{grid-column:span 1}
        @media(min-width:992px){.bento-col-8{grid-column:span 8}.bento-col-4{grid-column:span 4}.bento-col-12{grid-column:span 12}}
      `}</style>

      <div className="container">
        {/* <PageHeader title="Subscription Details" /> */}

        {flashMsg && (
          <div className={`alert ${flashMsg.ok ? 'alert-success' : 'alert-danger'} alert-dismissible fade show mb-4`}>
            <i className={`bi ${flashMsg.ok ? 'bi-check-circle' : 'bi-exclamation-circle'} me-2`} />
            {flashMsg.text}
            <button type="button" className="btn-close" onClick={() => setFlashMsg(null)} />
          </div>
        )}

        {/* Active Subscriptions Section */}
        <h2 style={{ fontFamily: 'Poppins', fontWeight: 500, fontSize: 26, color: '#1a1a1a', marginBottom: '1.5rem' }}>
          My Active Subscriptions
        </h2>
        {(() => {
          const activePlans: ActiveSub[] = [];
          if (isSuperAdmin) {
            if (data?.active_seller) activePlans.push(data.active_seller);
            if (data?.active_buyer) activePlans.push(data.active_buyer);
          } else if (data?.active) {
            activePlans.push(data.active);
          }

          if (activePlans.length === 0) {
            return (
              <div className="text-center py-5 bg-white rounded-4 border mb-5" style={{ borderRadius: '1.25rem' }}>
                <i className="bi bi-gem opacity-25" style={{ fontSize: '5rem', color: '#adb5bd' }} />
                <h3 className="mt-4 fw-bold" style={{ color: '#111' }}>No active plan found</h3>
                <p className="text-muted px-4">Unlock direct access to {userType === 'buyer' ? 'sellers' : 'buyers'} by subscribing to a plan.</p>
                {/*Namrata 19th Sep-BugUI.7 Start*/}
                <button
                  onClick={() => {
                    const el = document.getElementById('available-plans-section');
                    if (el) el.scrollIntoView({ behavior: 'smooth' });
                    else window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
                  }}
                  
                  //className="btn px-5 rounded-pill mt-3"
                  //style={{ width: 'auto', background: '#ffc63a', color: '#fff', border: 'none', padding: '12px 30px', fontWeight: 700, fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '0.1em' }}
                  className="btn px-5 rounded-pill mt-3 d-none d-sm-inline-block"
                  style={{ width: 'auto', background: '#ffc63a', color: '#fff', border: 'none', padding: '12px 30px', fontWeight: 700, fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '0.1em' }}
                >
                  Explore Membership Plans
                </button>
                {/* Mobile Button (Hidden on Desktop) */}
                <button
                  onClick={() => {
                    const el = document.getElementById('available-plans-section');
                    if (el) el.scrollIntoView({ behavior: 'smooth' });
                    else window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
                  }}
                  className="tier-btn-standard mt-4 mx-auto d-flex d-sm-none"
                  style={{ maxWidth: '260px' }}
                >
                  Explore Membership Plans
                </button>
                {/*Namrata 19th Sep-BugUI.7 End*/}
              </div>
            );
          }

          return activePlans.map((active, aIdx) => {
            const targetStr = active.expires_at.replace(' ', 'T');
            const expiryDate = new Date(targetStr);
            const isValid = !isNaN(expiryDate.getTime()) && expiryDate >= new Date();

            if (!isValid) return null;

            const used = active.usage_count;
            const limit = active.limit_value;
            const isQty = active.plan_type !== 'duration';
            const remaining = isQty ? Math.max(0, limit - used) : null;
            const pType = active.plan_user_type || userType;

            // Check if there are any premium (featured) plans available
            const plans = pType === 'seller' ? sellerPlans : buyerPlans;
            const premiumPlan = plans.find(p => Number(p.is_featured) === 1);
            const hasPremiumPlan = !!premiumPlan;

            let pct = 0;
            if (isQty) {
              pct = limit > 0 ? (used / limit) * 100 : 0;
            } else {
              const now = new Date().getTime();
              const start = new Date(active.starts_at).getTime();
              const end = new Date(active.expires_at).getTime();
              const total = end - start;
              const elapsed = now - start;
              pct = total > 0 ? (elapsed / total) * 100 : 0;
            }
            pct = Math.min(100, Math.max(0, pct));

            return (
              <div className="bento-grid mb-4" key={aIdx}>
                <div className={hasPremiumPlan ? 'bento-col-8' : 'bento-col-12'}>
                  <div style={{ background: '#fff', borderRadius: '1.25rem', padding: '2.5rem', position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: 280, border: '1px solid #f0f0f0', height: '100%' }}>
                    <div style={{ position: 'relative', zIndex: 1 }}>
                      <div className="d-flex flex-column flex-md-row align-items-start align-items-md-center gap-2 gap-md-3" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.75rem' }}>{/*Namrata 19th Sep-BugUI.8 added flex-column flex-md-row align-items-start align-items-md-center*/}
                        <span style={{ background: '#D7B467', color: '#fff', padding: '0.25rem 1rem', borderRadius: '9999px', fontSize: '0.6rem', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.2em', whiteSpace: 'nowrap'}}>Active {pType.toUpperCase()} Plan</span>
                        <span className="ms-2 ms-md-0" style={{ fontSize: '0.75rem', color: '#6b7280', fontWeight: 500 }}> {/*Namrata 19th Sep-BugUI.8 added classname ms-2 ms-md-0*/}
                          Valid For {active.duration_hours > 0 ? `${active.duration_hours} hour/s` : 'Unlimited hours'}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#9ca3af', marginBottom: '1rem' }}>
                        Started at {new Date(active.starts_at.replace(' ', 'T')).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </div>
                      <h2 style={{ fontSize: 'clamp(2rem,5vw,3.25rem)', fontWeight: 900, letterSpacing: '-0.04em', color: '#111', marginBottom: '0.6rem', lineHeight: 1 }}>{active.plan_name}</h2>
                      <p style={{ color: '#6b7280', fontSize: '0.88rem', maxWidth: '28rem', marginBottom: '2rem', textTransform: 'capitalize' }}>
                        {active.plan_type.toUpperCase()} BASED
                      </p>
                    </div>
                    <div style={{ position: 'relative', zIndex: 1 }}>
                      <div style={{ marginBottom: '0.6rem' }}>
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.35rem', whiteSpace: 'nowrap' }}>{/*Namrata 19th Sep-BugUI.8 Added whiteSpace: 'nowrap'*/}
                          <span style={{ fontSize: '2.5rem', fontWeight: 700, color: '#111', lineHeight: 1 }}>{isQty ? remaining : <CountdownTimer expiryDate={active.expires_at} />}</span>
                          {isQty ? (
                            <span style={{ fontSize: '0.72rem', color: '#6b7280', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.1em' }}>/ {limit}</span>
                          ) : (
                            <span style={{ fontSize: '0.72rem', color: '#6b7280', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.1em' }}>/ {active.duration_hours} hrs</span>
                          )}
                          <span style={{ fontSize: '0.72rem', color: '#6b7280', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.1em', marginLeft: '0.2rem' }}>{isQty ? userType === 'seller' ? 'Listing/s Left' : 'Contact/s Left' : 'Time Left'}</span>
                        </div>
                      </div>
                      <div style={{ width: '100%', height: 10, background: '#e7e8e8', borderRadius: '9999px', overflow: 'hidden' }}>
                        <div style={{ height: '100%', background: '#ffc63a', width: `${Math.max(2, 100 - pct)}%`, transition: 'width 0.5s' }} />
                      </div>
                    </div>
                    <div style={{ position: 'absolute', right: '-5rem', top: '-5rem', width: '20rem', height: '20rem', background: '#D7B467', opacity: 0.05, borderRadius: '50%', filter: 'blur(60px)', pointerEvents: 'none' }} />
                    <span className="material-symbols-outlined" style={{ position: 'absolute', right: '2rem', bottom: '1rem', opacity: 0.07, fontSize: '8rem', lineHeight: 1, pointerEvents: 'none', fontVariationSettings: "'FILL' 1, 'wght' 700, 'GRAD' 0, 'opsz' 48" }}>{pType === 'seller' ? 'storefront' : 'contacts'}</span>
                  </div>
                </div>
                {(() => {
                  const uc = data?.unlock_card || {};
                  const ucLabel = (uc as any)[`${pType}_unlock_label`] || 'Unlock More';
                  const ucTitle = (uc as any)[`${pType}_unlock_title`] || 'Elevate to a Higher Tier';
                  const
                    ucBtn = (uc as any)[`${pType}_unlock_btn`] || 'Upgrade Plan';
                  const defaultItems = pType === 'seller'
                    ? [{ icon: 'all_inclusive', text: 'Unlimited product listings' }, { icon: 'stars', text: 'Priority placement in search' }, { icon: 'insights', text: 'Advanced seller analytics' }, { icon: 'support_agent', text: 'Dedicated seller support' }]
                    : [{ icon: 'all_inclusive', text: 'Unlimited concierge contacts' }, { icon: 'stars', text: 'Early access to new listings' }, { icon: 'insights', text: 'Custom market reporting' }, { icon: 'support_agent', text: 'Priority support' }];
                  let ucItems: { icon: string; text: string }[] = defaultItems;
                  try {
                    const pJson = (uc as any)[`${pType}_unlock_items`];
                    const p = JSON.parse(pJson || '[]');
                    if (Array.isArray(p) && p.length) ucItems = p;
                  } catch { }

                  // Check if there are any premium (featured) plans available
                  const plans = pType === 'seller' ? sellerPlans : buyerPlans;
                  const premiumPlan = plans.find(p => Number(p.is_featured) === 1);

                  // Don't show unlock card if no premium plan is available
                  if (!premiumPlan) return null;

                  return (
                    <div className="bento-col-4">
                      <div style={{ background: '#e7efe5', borderRadius: '1.25rem', padding: '2.5rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', height: '100%', minHeight: 280, border: '1px solid #d1e4cf' }}>
                        <div>
                          <span style={{ color: '#D7B467', fontWeight: 700, fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.15em', display: 'block', marginBottom: '1.25rem' }}>{ucLabel}</span>
                          <h3 style={{ fontSize: '1.75rem', fontWeight: 700, letterSpacing: '-0.03em', color: '#1F2937', marginBottom: '1rem', lineHeight: 1.2 }}>{ucTitle}</h3>
                          <ul style={{ listStyle: 'none', padding: 0, marginBottom: 0 }}>
                            {ucItems.map((b, i) => (
                              <li key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.9rem', color: '#374151', fontSize: '0.85rem', fontWeight: 400 }}>
                                <span className="material-symbols-outlined" style={{ color: '#D7B467', fontSize: '1.1rem', flexShrink: 0, fontVariationSettings: "'FILL' 1, 'wght' 600, 'GRAD' 0, 'opsz' 24" }}>{b.icon}</span>
                                {b.text}
                              </li>
                            ))}
                          </ul>
                        </div>
                        <button onClick={() => openCheckout(premiumPlan)} style={{ display: 'block', width: '100%', textAlign: 'center', marginTop: '2rem', background: '#D7B467', color: '#fff', padding: '0.9rem', borderRadius: '9999px', fontWeight: 700, fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.15em', border: 'none', cursor: 'pointer', transition: 'background 0.3s' }}>
                          {ucBtn}
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            );
          });
        })()}

        {/* Seller Plans */}
        {(isSuperAdmin || userType === 'seller') && (
          <>
            <h2 id="available-plans-section" style={{ fontFamily: 'Poppins', fontWeight: 500, fontSize: 26, color: '#1a1a1a', marginBottom: '1.25rem' }}>
              {isSuperAdmin ? 'Seller Plans' : 'Available Plans'}
            </h2>
            {user && Number(user.blocked_seller) === 1 && !isSuperAdmin ? (
              <div className="text-center p-5 bg-white rounded-4 border mb-5" style={{ borderRadius: '1.25rem', border: '1px solid #fee2e2 !important' }}>
                <div className="mb-4" style={{ width: 80, height: 80, background: '#fee2e2', borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto' }}>
                  <i className="bi bi-shield-lock-fill" style={{ fontSize: '2.5rem', color: '#ef4444' }}></i>
                </div>
                <h3 style={{ fontWeight: 800, color: '#1a1a1a', marginBottom: 15 }}>Seller Privileges Restricted</h3>
                <p className="text-muted mb-0">Your seller account has been restricted by the administrator. You are currently unable to purchase new seller subscriptions or upgrade your plan.</p>
                <div className="mt-4 p-3" style={{ background: '#f9fafb', borderRadius: 12, border: '1px solid #eee', fontSize: '0.9rem', maxWidth: 500, margin: '20px auto 0' }}>
                  <i className="bi bi-info-circle me-2" style={{ color: '#6b7280' }}></i>
                  Please contact platform support for further assistance.
                </div>
              </div>
            ) : sellerPlans.length > 0 && (
              <div style={{ position: 'relative' }}>
                {sellerPlans.length > VISIBLE && (
                  <>
                    <button className="plan-arrow left" onClick={() => { if (sIdx === 0) { setSAnim(false); setSIdx(sellerPlans.length - 1); } else setSIdx(i => i - 1); }}><i className="bi bi-chevron-left" /></button>
                    <button className="plan-arrow right" onClick={() => setSIdx(i => i + 1)}><i className="bi bi-chevron-right" /></button>
                  </>
                )}
                <div style={{ overflow: 'hidden', width: '100%' }}>
                  <div style={{ display: 'flex', padding: '20px 0', width: `${(loopSeller.length / VISIBLE) * 100}%`, transform: sellerPlans.length > VISIBLE ? `translateX(calc(-${sIdx} * 100% / ${loopSeller.length}))` : 'none', transition: sAnim ? 'transform 0.6s cubic-bezier(0.4,0,0.2,1)' : 'none' }}>
                    {loopSeller.map((plan, idx) => {
                      const isPopular = Number(plan.is_most_selected) === 1;
                      const isFeatured = Number(plan.is_featured) === 1;
                      const cardClass = isFeatured ? 'tier-elite' : isPopular ? 'tier-standard' : 'tier-basic';
                      const btnClass = isFeatured ? 'tier-btn-elite' : isPopular ? 'tier-btn-standard' : 'tier-btn-basic';
                      const nameColor = isFeatured ? '#000000' : '#0a0a0a';
                      const typeColor = isFeatured ? '#734d26' : '#6b7280';
                      const priceColor = isFeatured ? '#000000' : '#0a0a0a';
                      const iconColor = '#fdc003';
                      const textColor = isFeatured ? '#000000' : '#2d2f2f';
                      return (
                        <div key={`${plan.id}-${idx}`} style={{ width: `${100 / loopSeller.length}%`, padding: '0 0.75rem', boxSizing: 'border-box', display: 'flex' }}>
                          <div className={cardClass} style={{ width: '100%' }}>
                            {isPopular && <div className="tier-badge">Most Selected</div>}
                            <div className="plan-hd-section" style={{ marginBottom: '3rem' }}>
                              <h3 className="plan-card-name" style={{ fontSize: '1.75rem', fontWeight: 900, color: nameColor, marginBottom: '0.4rem', letterSpacing: '-0.02em' }}>{plan.name}</h3>
                              <p style={{ fontSize: '0.82rem', fontWeight: 600, color: typeColor, margin: 0 }}>{plan.plan_type.toUpperCase()} BASED</p>
                            </div>
                            <div className="plan-price-section" style={{ marginBottom: '3rem' }}>
                              <div className="plan-price-block">
                                <span className="plan-price-main" style={{ color: priceColor }}>&#8377;{Number(plan.price || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })} </span>
                                {plan.base_price && Number(plan.base_price) > Number(plan.price) && (
                                  <span className="plan-price-strike">
                                    &#8377;{Number(plan.base_price).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                  </span>
                                )}
                              </div>
                            </div>
                            <ul className="plan-feat-list" style={{ listStyle: 'none', padding: 0, marginBottom: '4rem', flexGrow: 1, display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                              {(() => {
                                const coreFeatures = [
                                  { icon: plan.user_type === 'buyer' ? 'contacts' : 'storefront', text: `${plan.plan_type === 'duration' ? 'Unlimited' : plan.limit_value} ${plan.user_type === 'buyer' ? 'Contacts' : 'Listings'}` },
                                  { icon: 'schedule', text: `${Number(plan.duration_hours) > 0 ? plan.duration_hours + ' Hours' : 'Life-Time'} Validity` },
                                ];
                                let customFeatures: { icon: string; text: string }[] = [];
                                try { if (plan.features) customFeatures = JSON.parse(plan.features); } catch (e) { }

                                // Filter out custom features that might be duplicates of core features
                                const filteredCustom = customFeatures.filter(cf =>
                                  cf.text &&
                                  !cf.text.toLowerCase().includes('listing') &&
                                  !cf.text.toLowerCase().includes('contact') &&
                                  !cf.text.toLowerCase().includes('validity') &&
                                  !cf.text.toLowerCase().includes('hour')
                                );

                                const allFeatures = [...coreFeatures, ...filteredCustom];

                                return allFeatures.map((f, i) => (
                                  <li key={i} className="plan-feat-item" style={{ display: 'flex', alignItems: 'center', gap: '1rem', color: textColor }}>
                                    <span className="material-symbols-outlined" style={{ color: iconColor, fontSize: '1.3rem', flexShrink: 0, fontVariationSettings: isFeatured ? "'FILL' 1, 'wght' 600, 'GRAD' 0, 'opsz' 24" : "'FILL' 0, 'wght' 400, 'GRAD' 0, 'opsz' 24" }}>{f.icon}</span>
                                    <span style={{ fontSize: '0.875rem', fontWeight: isPopular ? 600 : 400 }}>{f.text}</span>
                                  </li>
                                ));
                              })()}
                            </ul>
                            {isActuallySuper ? (
                              <div className="d-flex flex-column gap-2" style={{ marginTop: 'auto' }}>
                                <button className="btn btn-sm btn-outline-secondary fw-bold rounded-pill" onClick={() => toggleFeatured(plan)} disabled={togglingId === plan.id}>{Number(plan.is_featured) === 1 ? 'Unset Premium' : 'Set Premium'}</button>
                                <button className="btn btn-sm fw-bold rounded-pill" style={{ background: '#fdc003', color: '#3d2b00', border: 'none' }} onClick={() => toggleMostSelected(plan)} disabled={togglingMsId === plan.id}>{Number(plan.is_most_selected) === 1 ? 'Unset Selected' : 'Set Selected'}</button>
                              </div>
                            ) : (
                              <button className={btnClass} onClick={() => openCheckout(plan)} style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                {isFeatured && (
                                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="currentColor" viewBox="0 0 24 24" style={{ position: 'absolute', left: '1.25rem', top: '50%', transform: 'translateY(-50%)' }}>
                                    <path d="M2 19h20v2H2v-2zM2 5l5 7.5L12 2l5 10.5L22 5v12H2V5z" />
                                  </svg>
                                )}
                                Buy Plan
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* Buyer Plans (Only for Admins or Buyer portal) */}
        {(isSuperAdmin || userType === 'buyer') && (
          <>
            <h2 id="buyer-plans-section" style={{ fontFamily: 'Poppins', fontWeight: 500, fontSize: 26, color: '#1a1a1a', marginTop: isSuperAdmin && sellerPlans.length > 0 ? '4rem' : '0', marginBottom: '1.25rem' }}>
              {isSuperAdmin ? 'Buyer Plans' : 'Available Plans'}
            </h2>
            {user && Number(user.blocked_buyer) === 1 && !isSuperAdmin ? (
              <div className="text-center p-5 bg-white rounded-4 border mb-5" style={{ borderRadius: '1.25rem', border: '1px solid #fee2e2 !important' }}>
                <div className="mb-4" style={{ width: 80, height: 80, background: '#fee2e2', borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto' }}>
                  <i className="bi bi-shield-lock-fill" style={{ fontSize: '2.5rem', color: '#ef4444' }}></i>
                </div>
                <h3 style={{ fontWeight: 800, color: '#1a1a1a', marginBottom: 15 }}>Buyer Privileges Restricted</h3>
                <p className="text-muted mb-0">Your buyer account has been restricted by the administrator. You are currently unable to purchase new buyer subscriptions or upgrade your plan.</p>
                <div className="mt-4 p-3" style={{ background: '#f9fafb', borderRadius: 12, border: '1px solid #eee', fontSize: '0.9rem', maxWidth: 500, margin: '20px auto 0' }}>
                  <i className="bi bi-info-circle me-2" style={{ color: '#6b7280' }}></i>
                  Please contact platform support for further assistance.
                </div>
              </div>
            ) : buyerPlans.length > 0 && (
              <div style={{ position: 'relative' }}>
                {buyerPlans.length > VISIBLE && (
                  <>
                    <button className="plan-arrow left" onClick={() => { if (bIdx === 0) { setBAnim(false); setBIdx(buyerPlans.length - 1); } else setBIdx(i => i - 1); }}><i className="bi bi-chevron-left" /></button>
                    <button className="plan-arrow right" onClick={() => setBIdx(i => i + 1)}><i className="bi bi-chevron-right" /></button>
                  </>
                )}
                <div style={{ overflow: 'hidden', width: '100%' }}>
                  <div style={{ display: 'flex', padding: '20px 0', width: `${(loopBuyer.length / VISIBLE) * 100}%`, transform: buyerPlans.length > VISIBLE ? `translateX(calc(-${bIdx} * 100% / ${loopBuyer.length}))` : 'none', transition: bAnim ? 'transform 0.6s cubic-bezier(0.4,0,0.2,1)' : 'none' }}>
                    {loopBuyer.map((plan, idx) => {
                      const isPopular = Number(plan.is_most_selected) === 1;
                      const isFeatured = Number(plan.is_featured) === 1;
                      const cardClass = isFeatured ? 'tier-elite' : isPopular ? 'tier-standard' : 'tier-basic';
                      const btnClass = isFeatured ? 'tier-btn-elite' : isPopular ? 'tier-btn-standard' : 'tier-btn-basic';
                      const nameColor = isFeatured ? '#000000' : '#0a0a0a';
                      const typeColor = isFeatured ? '#734d26' : '#6b7280';
                      const priceColor = isFeatured ? '#000000' : '#0a0a0a';
                      const iconColor = '#fdc003';
                      const textColor = isFeatured ? '#000000' : '#2d2f2f';
                      return (
                        <div key={`${plan.id}-${idx}`} style={{ width: `${100 / loopBuyer.length}%`, padding: '0 0.75rem', boxSizing: 'border-box', display: 'flex' }}>
                          <div className={cardClass} style={{ width: '100%' }}>
                            {isPopular && <div className="tier-badge">Most Selected</div>}
                            <div className="plan-hd-section" style={{ marginBottom: '3rem' }}>
                              <h3 className="plan-card-name" style={{ fontSize: '1.75rem', fontWeight: 900, color: nameColor, marginBottom: '0.4rem', letterSpacing: '-0.02em' }}>{plan.name}</h3>
                              <p style={{ fontSize: '0.82rem', fontWeight: 600, color: typeColor, margin: 0 }}>{plan.plan_type.toUpperCase()} BASED</p>
                            </div>
                            <div className="plan-price-section" style={{ marginBottom: '3rem' }}>
                              <div className="plan-price-block">
                                <span className="plan-price-main" style={{ color: priceColor }}>&#8377;{Number(plan.price || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                                {plan.base_price && Number(plan.base_price) > Number(plan.price) && (
                                  <span className="plan-price-strike">
                                    &#8377;{Number(plan.base_price).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                  </span>
                                )}
                              </div>
                            </div>
                            <ul className="plan-feat-list" style={{ listStyle: 'none', padding: 0, marginBottom: '4rem', flexGrow: 1, display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                              {(() => {
                                const coreFeatures = [
                                  { icon: 'contacts', text: `${plan.plan_type === 'duration' ? 'Unlimited' : plan.limit_value} Contacts` },
                                  { icon: 'schedule', text: `${Number(plan.duration_hours) > 0 ? plan.duration_hours + ' Hours' : 'Life-Time'} Validity` },
                                ];
                                let customFeatures: { icon: string; text: string }[] = [];
                                try { if (plan.features) customFeatures = JSON.parse(plan.features); } catch (e) { }

                                const filteredCustom = customFeatures.filter(cf =>
                                  cf.text &&
                                  !cf.text.toLowerCase().includes('contact') &&
                                  !cf.text.toLowerCase().includes('validity') &&
                                  !cf.text.toLowerCase().includes('hour')
                                );

                                const allFeatures = [...coreFeatures, ...filteredCustom];

                                return allFeatures.map((f, i) => (
                                  <li key={i} className="plan-feat-item" style={{ display: 'flex', alignItems: 'center', gap: '1rem', color: textColor }}>
                                    <span className="material-symbols-outlined" style={{ color: iconColor, fontSize: '1.3rem', flexShrink: 0, fontVariationSettings: isFeatured ? "'FILL' 1, 'wght' 600, 'GRAD' 0, 'opsz' 24" : "'FILL' 0, 'wght' 400, 'GRAD' 0, 'opsz' 24" }}>{f.icon}</span>
                                    <span style={{ fontSize: '0.875rem', fontWeight: isPopular ? 600 : 400 }}>{f.text}</span>
                                  </li>
                                ));
                              })()}
                            </ul>
                            {isActuallySuper ? (
                              <div className="d-flex flex-column gap-2" style={{ marginTop: 'auto' }}>
                                <button className="btn btn-sm btn-outline-secondary fw-bold rounded-pill" onClick={() => toggleFeatured(plan)} disabled={togglingId === plan.id}>{Number(plan.is_featured) === 1 ? 'Unset Premium' : 'Set Premium'}</button>
                                <button className="btn btn-sm fw-bold rounded-pill" style={{ background: '#fdc003', color: '#3d2b00', border: 'none' }} onClick={() => toggleMostSelected(plan)} disabled={togglingMsId === plan.id}>{Number(plan.is_most_selected) === 1 ? 'Unset Selected' : 'Set Selected'}</button>
                              </div>
                            ) : (
                              <button className={btnClass} onClick={() => openCheckout(plan)} style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                {isFeatured && (
                                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="currentColor" viewBox="0 0 24 24" style={{ position: 'absolute', left: '1.25rem', top: '50%', transform: 'translateY(-50%)' }}>
                                    <path d="M2 19h20v2H2v-2zM2 5l5 7.5L12 2l5 10.5L22 5v12H2V5z" />
                                  </svg>
                                )}
                                Buy Plan
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* ── Payment Modal ── */}
      {modalOpen && (
        <div className="pay-modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) closeModal(); }}>
          <div className="pay-modal">
            <div className="pay-modal-header">
              <div>
                <h5 className="fw-bold mb-0">Complete Payment</h5>
                <p className="text-muted small mb-0">Secure checkout via PhonePe</p>
              </div>
              <button className="close-btn" onClick={closeModal} disabled={paying}>
                <i className="bi bi-x-lg" />
              </button>
            </div>

            {checkoutLoading ? (
              <div className="text-center py-5">
                <div className="spinner-border" style={{ color: '#ffc63a' }} />
                <p className="text-muted mt-3 small">Loading plan details…</p>
              </div>
            ) : checkoutData && (
              <div className="pay-modal-body">
                <div className="row g-4">

                  {/* Left — Plan info */}
                  <div className="col-md-6">
                    {/* Plan card */}
                    <div className="d-flex align-items-center p-3 rounded-3 border border-warning-subtle mb-4" style={{ background: '#fffdf5' }}>
                      <div className="rounded-circle d-flex align-items-center justify-content-center me-3 flex-shrink-0"
                        style={{ width: 46, height: 46, background: '#000', color: '#ffc63a' }}>
                        <i className="bi bi-gem fs-5" />
                      </div>
                      <div className="flex-grow-1">
                        <h6 className="fw-bold mb-0">{checkoutData?.plan?.name}</h6>
                        <span className="plan-chip">{checkoutData?.plan?.plan_type}</span>
                      </div>
                      <div className="fw-bold">₹{Number(checkoutData?.plan?.price || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
                    </div>

                    {/* Privileges */}
                    <h6 className="fw-bold mb-3">What you get</h6>
                    <ul className="list-unstyled privilege-list">
                      {(() => {
                        let features: { icon: string; text: string }[] = [];
                        try { if (checkoutData?.plan?.features) features = JSON.parse(checkoutData.plan.features); } catch (e) { }
                        if (!features.length) {
                          return (
                            <>
                              <li>
                                <i className="bi bi-check-circle-fill text-success mt-1 flex-shrink-0" />
                                {checkoutData?.plan?.plan_type === 'quantity'
                                  ? <span><strong>{checkoutData?.plan?.limit_value}</strong> {userType === 'buyer' ? 'contact' : 'listing'} slots</span>
                                  : <span><strong>Unlimited</strong> {userType === 'buyer' ? 'contacts' : 'listings'} for the duration</span>}
                              </li>
                              <li>
                                <i className="bi bi-check-circle-fill text-success mt-1 flex-shrink-0" />
                                <span>Validity:&nbsp;<strong>{Number(checkoutData?.plan?.duration_hours || 0) > 0 ? checkoutData?.plan?.duration_hours + ' Hours' : 'Life-Time'}</strong></span>
                              </li>
                            </>
                          );
                        }
                        return features.map((f, i) => (
                          <li key={i}>
                            <span className="material-symbols-outlined text-success" style={{ fontSize: '1.2rem', flexShrink: 0, fontVariationSettings: "'FILL' 1" }}>{f.icon}</span>
                            <span>{f.text}</span>
                          </li>
                        ));
                      })()}
                    </ul>

                    {/* Billing info */}
                    <div className="p-3 rounded-3 bg-light border mt-3">
                      <p className="fw-bold mb-1 small">{checkoutData?.user.name}</p>
                      <p className="text-muted mb-0" style={{ fontSize: '.8rem' }}>{checkoutData?.user.email}</p>
                      {checkoutData?.user.mobile && <p className="text-muted mb-0" style={{ fontSize: '.8rem' }}>{checkoutData.user.mobile}</p>}
                    </div>
                  </div>

                  {/* Right — Pricing + Pay */}
                  <div className="col-md-6">
                    <h6 className="fw-bold mb-3">Price Breakdown</h6>

                    <div className="price-row">
                      <span className="text-muted">Subscription Price</span>
                      <span className="fw-semibold">₹{basePrice.toFixed(2)}</span>
                    </div>

                    {checkoutData?.charge_breakdown.map((c, i) => (
                      <div key={i} className="price-row">
                        <span className="text-muted">{c.name}&nbsp;({c.type === 'percentage' ? `${c.value}%` : 'Fixed'})</span>
                        <span className="fw-semibold">₹{Number(c.amount).toFixed(2)}</span>
                      </div>
                    ))}

                    {referralDiscount > 0 ? (
                      <div className="price-row text-success">
                        <span className="fw-bold">Referral Credit</span>
                        <span className="fw-bold">− ₹{referralDiscount.toFixed(2)}</span>
                      </div>
                    ) : (checkoutData.total_referral_balance ?? 0) > 0 && basePrice >= (checkoutData.referral_min_purchase || 0) && (
                      <div className="price-row text-muted" style={{ fontSize: '0.85rem', fontStyle: 'italic' }}>
                        <span>Referral Credit (available)</span>
                        <span>₹{Math.min(checkoutData.total_referral_balance ?? 0, (basePrice * 50 / 100)).toFixed(2)}</span>
                      </div>
                    )}

                    {effectiveCouponDiscount > 0 && (
                      <div className="price-row text-success">
                        <span className="fw-bold">Coupon ({appliedCoupon})</span>
                        <span className="fw-bold">− ₹{effectiveCouponDiscount.toFixed(2)}</span>
                      </div>
                    )}

                    <div className="price-total">
                      <div className="d-flex flex-column">
                        <span>Total Payable</span>
                        {rawTotal <= 0 && (
                          <span className="text-muted" style={{ fontSize: '0.68rem', fontWeight: 'normal' }}>
                            (₹1.00 minimum payment gateway charge)
                          </span>
                        )}
                      </div>
                      <span style={{ color: '#ffc63a' }}>₹{Math.max(1, displayTotal).toFixed(2)}</span>
                    </div>

                    {/* Referral Balance Toggle */}
                    {(checkoutData.total_referral_balance ?? 0) > 0 && (
                      <div className="mt-4" style={{
                        background: useReferral && referralDiscount > 0 ? 'rgba(16,185,129,0.06)' : '#f8f9fa',
                        border: `1.5px solid ${useReferral && referralDiscount > 0 ? 'rgba(16,185,129,0.3)' : '#e5e7eb'}`,
                        borderRadius: '10px',
                        padding: '12px 14px',
                        transition: 'all 0.2s',
                        marginBottom: '1rem'
                      }}>
                        <div className="d-flex align-items-center justify-content-between">
                          <div className="d-flex align-items-center gap-2">
                            <i className="bi bi-gift-fill" style={{ color: useReferral && referralDiscount > 0 ? '#10b981' : '#9ca3af', fontSize: '1.1rem' }}></i>
                            <div>
                              <div className="fw-bold" style={{ fontSize: '0.85rem' }}>
                                Referral Balance
                                {useReferral && referralDiscount > 0 && (
                                  <span className="ms-2 badge" style={{ background: '#10b981', color: '#fff', fontSize: '0.7rem', borderRadius: '50px', padding: '2px 8px' }}>
                                    Applied
                                  </span>
                                )}
                              </div>
                              <div style={{ fontSize: '0.78rem', color: '#6b7280' }}>
                                ₹{(checkoutData.total_referral_balance ?? 0).toFixed(2)} available
                                {useReferral && referralDiscount === 0 && basePrice < (checkoutData.referral_min_purchase || 0) && (
                                  <div className="text-danger mt-1" style={{ fontSize: '0.72rem' }}>
                                    <i className="bi bi-info-circle me-1"></i>
                                    Min purchase of ₹{(checkoutData.referral_min_purchase || 0).toFixed(0)} required
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                          {basePrice >= (checkoutData.referral_min_purchase || 0) && (
                            <button
                              onClick={toggleReferral}
                              style={{
                                background: useReferral ? 'rgba(239,68,68,0.08)' : '#10b981',
                                color: useReferral ? '#ef4444' : '#fff',
                                border: `1px solid ${useReferral ? 'rgba(239,68,68,0.2)' : '#10b981'}`,
                                borderRadius: '8px',
                                padding: '5px 14px',
                                fontSize: '0.78rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                transition: 'all 0.2s',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {useReferral ? 'Remove' : 'Apply'}
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Coupon */}
                    <div className="mt-4 mb-3">
                      <label className="form-label small fw-bold">Apply Coupon Code</label>
                      <div className="input-group">
                        <input
                          type="text"
                          className="form-control coupon-input text-uppercase"
                          placeholder={isReferralCovered ? "Coupon disabled (Referral covers price)" : "Enter code"}
                          value={couponCode}
                          onChange={(e) => setCouponCode(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && applyCoupon()}
                        />
                        <button
                          className="btn btn-outline-secondary coupon-btn fw-bold"
                          onClick={applyCoupon}
                        >
                          {couponLoading ? <span className="spinner-border spinner-border-sm" /> : 'Apply'}
                        </button>
                      </div>
                      {isReferralCovered ? (
                        <div className="small mt-1 text-warning d-flex align-items-center gap-1" style={{ fontSize: '0.75rem' }}>
                          <i className="bi bi-info-circle" />
                          Referral credit covers the full plan price. Coupon code cannot be applied.
                        </div>
                      ) : couponMsg && (
                        <div className={`small mt-1 ${couponMsg.ok ? 'text-success' : 'text-danger'}`}>
                          <i className={`bi ${couponMsg.ok ? 'bi-check-circle' : 'bi-exclamation-circle'} me-1`} />
                          {couponMsg.text}
                        </div>
                      )}
                    </div>

                    <div className="alert alert-warning small border-0 py-2 d-flex gap-2 align-items-start"
                      style={{ background: 'rgba(255,198,58,.12)', borderRadius: 8 }}>
                      <i className="bi bi-shield-lock-fill fs-6 flex-shrink-0" style={{ color: '#ffc63a' }} />
                      <span>Payments are 256-bit encrypted and secure via PhonePe.</span>
                    </div>

                    <button
                      className="btn-pay d-flex align-items-center justify-content-center gap-2"
                      onClick={processPayment}
                      disabled={paying}
                    >
                      {paying ? (
                        <><span className="spinner-border spinner-border-sm" /> Redirecting to PhonePe…</>
                      ) : (
                        <><i className="bi bi-wallet2 fs-5" /> Pay ₹{Math.max(1, displayTotal).toFixed(2)}</>
                      )}
                    </button>

                    <div className="gateway-logo mt-3">
                      <i className="bi bi-lock-fill" />
                      <span>Secured by PhonePe Payment Gateway</span>
                    </div>
                  </div>

                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
