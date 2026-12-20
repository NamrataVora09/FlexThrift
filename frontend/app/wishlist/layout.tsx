// Gemini-B3_2026-12-20 START
import type { Metadata } from 'next';

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function PrivatePortalLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
// Gemini-B3_2026-12-20 END
