import type { Metadata } from 'next';
import 'bootstrap/dist/css/bootstrap.min.css';
import '@/styles/globals.css';
import { AuthProvider } from '@/lib/auth-context';
import { SystemProvider } from '@/lib/system-context';
import BootstrapClient from '@/components/BootstrapClient';
import ToastProvider from '@/components/ToastProvider';

import { getLandingContent, getSeoSetting } from '@/lib/server-fetch';

export async function generateMetadata(): Promise<Metadata> {
  const [content, seo] = await Promise.all([
    getLandingContent(),
    getSeoSetting('home'),
  ]);

  // Gemini-B3_2026-12-20 START
  // OLD CODE — retained for reference
  // const siteName = content?.site_name || 'Flex Market';
  const rawSiteName = content?.site_name || 'FlexThrift';
  const siteName = /^flex\s*market$/i.test(rawSiteName.trim()) ? 'FlexThrift' : rawSiteName;
  // Gemini-B3_2026-12-20 END
  const title = seo?.title || siteName;
  const description = seo?.meta_description || `Buy, Sell & Rent — ${siteName}`;
  const keywords = seo?.meta_keywords || undefined;

  return {
    title,
    description,
    ...(keywords && { keywords }),
    openGraph: {
      title: seo?.og_title || title,
      description: seo?.og_description || description,
      siteName,
    },
  };
}

import GeolocationBlocker from '@/components/shared/GeolocationBlocker';
import SystemLockBlocker from '@/components/shared/SystemLockBlocker';
import PopupAdManager from '@/components/shared/PopupAdManager';
// Gemini-F5_2026-12-15
import GoogleAnalytics from '@/components/shared/GoogleAnalytics';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Manrope:wght@400;600;700;800&family=Maven+Pro:wght@400;500;600;700;800;900&family=Poppins:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <link
          href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.css"
          rel="stylesheet"
        />
        <link
          rel="stylesheet"
          href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        {/* Gemini-F5_2026-12-15 START */}
        {/* OLD CODE — retained for reference
        <SystemProvider>
          <AuthProvider>
            <SystemLockBlocker>
              <GeolocationBlocker>
                {children}
                <PopupAdManager />
              </GeolocationBlocker>
            </SystemLockBlocker>
          </AuthProvider>
        </SystemProvider>
        */}
        <SystemProvider>
          <AuthProvider>
            <GoogleAnalytics />
            <SystemLockBlocker>
              <GeolocationBlocker>
                {children}
                <PopupAdManager />
              </GeolocationBlocker>
            </SystemLockBlocker>
          </AuthProvider>
        </SystemProvider>
        {/* Gemini-F5_2026-12-15 END */}
        <ToastProvider />
        <BootstrapClient />
      </body>
    </html>
  );
}