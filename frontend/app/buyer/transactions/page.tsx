import { Metadata } from 'next';
import TransactionsReportsView from '@/components/shared/TransactionsReportsView';

export const metadata: Metadata = {
  // Gemini-B3_2026-12-20 START
  // title: 'Transactions & Reports — Buyer — FlexMarket',
  // description: 'View your transaction reports and history on FlexMarket.',
  title: 'Transactions & Reports — Buyer — FlexThrift',
  description: 'View your transaction reports and history on FlexThrift.',
  // Gemini-B3_2026-12-20 END
};

export default function BuyerTransactionsPage() {
  return <TransactionsReportsView role="buyer" />;
}
