'use client';

// Gemini-F5_2026-12-15 START
export const GA4_MEASUREMENT_ID_REGEX = /^G-[A-Z0-9]{4,20}$/;

const EXCLUDED_GA_ROLES = new Set(['admin', 'super_admin']);

type GtagFn = (...args: unknown[]) => void;

interface AnalyticsWindow extends Window {
  dataLayer?: unknown[];
  gtag?: GtagFn;
  [key: `ga-disable-${string}`]: boolean | undefined;
}

function getAnalyticsWindow(): AnalyticsWindow {
  return window as unknown as AnalyticsWindow;
}

let activeMeasurementId: string | null = null;
let roleExcluded = false;
let isConfigured = false;
const initializedIds = new Set<string>();
const pendingEvents: Array<{ eventName: string; params: Record<string, unknown> }> = [];

/**
 * Validates and normalizes a GA4 Measurement ID (e.g., G-XXXXXXXXXX).
 * Returns an empty string when unset or invalid.
 */
export function normalizeGaMeasurementId(raw?: string | null): string {
  if (!raw) return '';
  const cleaned = String(raw).trim().toUpperCase();
  return GA4_MEASUREMENT_ID_REGEX.test(cleaned) ? cleaned : '';
}

/**
 * Returns true if the given role must be excluded from GA4 customer footfall.
 */
export function isExcludedGaRole(role?: string | null): boolean {
  return Boolean(role && EXCLUDED_GA_ROLES.has(String(role).toLowerCase()));
}

function readStoredUserRole(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = localStorage.getItem('flex_user');
    if (!raw) return '';
    const parsed = JSON.parse(raw);
    return String(parsed?.role || '');
  } catch {
    return '';
  }
}

/**
 * Updates active GA4 configuration and applies Google's official opt-out flag
 * immediately when an admin or super_admin is logged in.
 */
export function configureAnalytics(measurementId: string | null, excluded: boolean): void {
  activeMeasurementId = measurementId || null;
  roleExcluded = excluded;
  isConfigured = true;

  if (typeof window !== 'undefined' && measurementId) {
    getAnalyticsWindow()[`ga-disable-${measurementId}`] = excluded;
  }

  if (excluded || !activeMeasurementId) {
    pendingEvents.length = 0;
  }
}

/**
 * Initializes window.dataLayer and window.gtag stub once per Measurement ID.
 * Uses send_page_view: false so Next.js SPA route tracking prevents double-counting.
 */
export function initGtagConfig(measurementId: string): void {
  if (typeof window === 'undefined' || !measurementId) {
    return;
  }

  if (!initializedIds.has(measurementId)) {
    const w = getAnalyticsWindow();
    w.dataLayer = w.dataLayer || [];
    // Gemini-F5_2026-12-15 START
    // OLD CODE — retained for reference (plain Array from ...args is ignored by gtag.js)
    // if (typeof w.gtag !== 'function') {
    //   w.gtag = function gtag(...args: unknown[]) {
    //     w.dataLayer!.push(args);
    //   };
    // }
    // NEW CODE — gtag.js strictly requires native `arguments` objects in dataLayer
    if (typeof w.gtag !== 'function') {
      // eslint-disable-next-line prefer-rest-params
      w.gtag = function gtag() {
        // eslint-disable-next-line prefer-rest-params
        w.dataLayer!.push(arguments);
      };
    }
    // Gemini-F5_2026-12-15 END

    w.gtag('js', new Date());
    w.gtag('config', measurementId, {
      send_page_view: false,
    });

    initializedIds.add(measurementId);
  }

  if (!roleExcluded && pendingEvents.length > 0 && canSendAnalytics()) {
    const queued = pendingEvents.splice(0, pendingEvents.length);
    queued.forEach((evt) => trackEvent(evt.eventName, evt.params));
  }
}

/**
 * Guard ensuring GA4 events never fire when disabled, uninitialized, or
 * while an admin / super_admin is logged in.
 */
export function canSendAnalytics(): boolean {
  if (typeof window === 'undefined') return false;
  if (!activeMeasurementId || roleExcluded) return false;
  if (isExcludedGaRole(readStoredUserRole())) return false;
  const w = getAnalyticsWindow();
  return typeof w.gtag === 'function';
}

/**
 * Sends a single GA4 page_view hit for initial loads and Next.js SPA route changes.
 */
export function trackPageView(pagePath: string, pageTitle?: string, userRole?: string): void {
  if (!canSendAnalytics() || !activeMeasurementId) return;

  const w = getAnalyticsWindow();
  w.gtag!('event', 'page_view', {
    send_to: activeMeasurementId,
    page_path: pagePath,
    page_location: window.location.href,
    page_title: pageTitle || document.title || undefined,
    user_role: userRole || 'guest',
  });
}

/**
 * Sends a non-PII GA4 custom or recommended e-commerce funnel event.
 */
export function trackEvent(eventName: string, params: Record<string, unknown> = {}): void {
  if (typeof window === 'undefined') return;
  if (isExcludedGaRole(readStoredUserRole()) || roleExcluded) return;

  if (!isConfigured) {
    if (pendingEvents.length < 20) {
      pendingEvents.push({ eventName, params });
    }
    return;
  }

  if (!canSendAnalytics() || !activeMeasurementId) return;

  const w = getAnalyticsWindow();
  w.gtag!('event', eventName, {
    send_to: activeMeasurementId,
    ...params,
  });
}
// Gemini-F5_2026-12-15 END
