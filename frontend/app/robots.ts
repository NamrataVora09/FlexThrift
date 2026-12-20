// Gemini-B3_2026-12-20 START
import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/buyer/browse', '/buyer/product/'],
        disallow: [
          '/admin',
          '/admin/',
          '/superadmin',
          '/superadmin/',
          '/buyer/dashboard',
          '/buyer/my-offers',
          '/buyer/my-orders',
          '/buyer/order',
          '/buyer/order-payment-callback',
          '/buyer/contacts',
          '/buyer/notifications',
          '/buyer/products',
          '/buyer/profile',
          '/buyer/referral',
          '/buyer/subscriptions',
          '/buyer/transactions',
          '/buyer/checkout-plan',
          '/buyer/payment-callback',
          '/buyer/help',
          '/buyer/cart',
          '/buyer/checkout',
          '/buyer/chat',
          '/buyer/messages',
          '/seller',
          '/seller/',
          '/delivery',
          '/delivery/',
          '/cart',
          '/checkout',
          '/wishlist',
          '/verify-otp',
          '/forgot-password',
          '/api/',
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
// Gemini-B3_2026-12-20 END
