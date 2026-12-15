'use client';

// Gemini-F5_2026-12-15 START
import { Suspense, useEffect, useMemo, useRef } from 'react';
import Script from 'next/script';
import { usePathname, useSearchParams } from 'next/navigation';
import { useSystem } from '@/lib/system-context';
import { useAuth } from '@/lib/auth-context';
import {
  configureAnalytics,
  initGtagConfig,
  isExcludedGaRole,
  normalizeGaMeasurementId,
  trackPageView,
} from '@/lib/analytics';

interface RouteTrackerProps {
  measurementId: string;
  excluded: boolean;
  userRole: string;
}

function RouteChangeTracker({ measurementId, excluded, userRole }: RouteTrackerProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lastTrackedPathRef = useRef<string>('');

  const fullPath = useMemo(() => {
    const query = searchParams?.toString();
    return query ? `${pathname || '/'}?${query}` : (pathname || '/');
  }, [pathname, searchParams]);

  useEffect(() => {
    if (!measurementId || excluded) {
      lastTrackedPathRef.current = '';
      return;
    }

    if (lastTrackedPathRef.current === fullPath) {
      return;
    }

    // Short delay lets Next.js commit route metadata/document.title before recording page_view.
    const timer = window.setTimeout(() => {
      lastTrackedPathRef.current = fullPath;
      trackPageView(fullPath, document.title, userRole);
    }, 100);

    return () => window.clearTimeout(timer);
  }, [fullPath, measurementId, excluded, userRole]);

  return null;
}

export default function GoogleAnalytics() {
  const { settings, isLoading: systemLoading } = useSystem();
  const { user, isLoading: authLoading } = useAuth();

  const effectiveMeasurementId = useMemo(() => {
    const dbEnabledRaw = settings?.ga4_enabled;
    const isExplicitlyDisabled = dbEnabledRaw === '0' || dbEnabledRaw === 'false' || dbEnabledRaw === false;
    if (isExplicitlyDisabled) return '';

    const dbId = normalizeGaMeasurementId(settings?.ga4_measurement_id);
    if (dbEnabledRaw === '1' || dbEnabledRaw === 'true' || dbEnabledRaw === true) {
      return dbId;
    }

    // Fallback to environment variable if DB toggle has not been configured yet
    return dbId || normalizeGaMeasurementId(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID);
  }, [settings?.ga4_enabled, settings?.ga4_measurement_id]);

  const isAdminExcluded = isExcludedGaRole(user?.role);
  const readyToTrack = !systemLoading && !authLoading && Boolean(effectiveMeasurementId) && !isAdminExcluded;
  const userRoleLabel = user ? (user.user_type || user.role || 'user') : 'guest';

  useEffect(() => {
    if (systemLoading || authLoading) return;

    configureAnalytics(effectiveMeasurementId || null, isAdminExcluded);
    if (effectiveMeasurementId && !isAdminExcluded) {
      initGtagConfig(effectiveMeasurementId);
    }
  }, [effectiveMeasurementId, isAdminExcluded, systemLoading, authLoading]);

  if (systemLoading || authLoading || !effectiveMeasurementId || isAdminExcluded) {
    return null;
  }

  return (
    <>
      <Script
        id="ga4-gtag-script"
        src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(effectiveMeasurementId)}`}
        strategy="afterInteractive"
      />
      {readyToTrack && (
        <Suspense fallback={null}>
          <RouteChangeTracker
            measurementId={effectiveMeasurementId}
            excluded={isAdminExcluded}
            userRole={userRoleLabel}
          />
        </Suspense>
      )}
    </>
  );
}
// Gemini-F5_2026-12-15 END
