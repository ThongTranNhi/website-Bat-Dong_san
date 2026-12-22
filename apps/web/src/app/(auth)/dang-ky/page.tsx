import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RegisterFlow } from '@/features/auth/RegisterFlow';

export const metadata: Metadata = { title: 'Đăng ký tài khoản — Asteria Property' };

export default function RegisterPage() {
  return (
    <Suspense>
      <RegisterFlow />
    </Suspense>
  );
}
