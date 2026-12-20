import { Metadata } from 'next';
import HeatmapClient from './HeatmapClient';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Registration Heatmap — SuperAdmin — FlexMarket',
  // description: 'Visualize user registration attempts and service zones on FlexMarket.',
  title: 'Registration Heatmap — SuperAdmin — FlexThrift',
  description: 'Visualize user registration attempts and service zones on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function HeatmapPage() {
  return <HeatmapClient />;
}
