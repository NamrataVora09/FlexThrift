import { Metadata } from 'next';
import TransactionsReportsView from '@/components/shared/TransactionsReportsView';

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Transactions & Reports — SuperAdmin — FlexMarket',
  // description: 'View transaction reports and history on FlexMarket.',
  title: 'Transactions & Reports — SuperAdmin — FlexThrift',
  description: 'View transaction reports and history on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default function SuperAdminTransactionsPage() {
  return <TransactionsReportsView role="super_admin" />;
}
