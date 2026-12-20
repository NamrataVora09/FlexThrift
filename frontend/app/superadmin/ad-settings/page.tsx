import { Metadata } from 'next';
import AdSettingsClient from './AdSettingsClient';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Ad Settings — SuperAdmin — FlexMarket',
  // description: 'Configure advertisement settings and ad slots on FlexMarket.',
  title: 'Ad Settings — SuperAdmin — FlexThrift',
  description: 'Configure advertisement settings and ad slots on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function AdSettingsPage() {
  return <AdSettingsClient />;
}
