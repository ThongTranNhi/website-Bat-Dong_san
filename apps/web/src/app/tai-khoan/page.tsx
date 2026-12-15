import type { Metadata } from 'next';
import { AccountOverview } from '@/features/account/AccountOverview';

export const metadata: Metadata = { title: 'Tài khoản — Asteria Property' };

export default function AccountPage() {
  return <AccountOverview />;
}
