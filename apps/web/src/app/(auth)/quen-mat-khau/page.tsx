import type { Metadata } from 'next';
import { ForgotPasswordFlow } from '@/features/auth/ForgotPasswordFlow';

export const metadata: Metadata = { title: 'Quên mật khẩu — Asteria Property' };

export default function ForgotPasswordPage() {
  return <ForgotPasswordFlow />;
}
