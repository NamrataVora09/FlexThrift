import { Metadata } from 'next';
import SettingsClient from './SettingsClient';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'System Settings — SuperAdmin — FlexMarket',
  // description: 'Configure system-wide settings and maintenance on FlexMarket.',
  title: 'System Settings — SuperAdmin — FlexThrift',
  description: 'Configure system-wide settings and maintenance on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function SystemSettingsPage() {
  return <SettingsClient />;
}
