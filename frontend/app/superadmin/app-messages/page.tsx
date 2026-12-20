import { Metadata } from 'next';
import ErrorMessagesClient from './ErrorMessagesClient';

export const revalidate = 60;

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Error Messages — SuperAdmin — FlexMarket',
  // description: 'Manage dynamic error and notification messages on FlexMarket.',
  title: 'Error Messages — SuperAdmin — FlexThrift',
  description: 'Manage dynamic error and notification messages on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default async function ErrorMessagesPage() {
  return <ErrorMessagesClient />;
}
