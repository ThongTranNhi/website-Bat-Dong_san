import type { Metadata } from 'next';
import { SecuritySettings } from '@/features/account/SecuritySettings';

export const metadata: Metadata = { title: 'Bảo mật tài khoản — Asteria Property' };

export default function SecurityPage() {
  return <SecuritySettings />;
}
