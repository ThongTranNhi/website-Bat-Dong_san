import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginFlow } from '@/features/auth/LoginFlow';

export const metadata: Metadata = { title: 'Đăng nhập — Asteria Property' };

export default function LoginPage() {
  return (
    <Suspense>
      <LoginFlow />
    </Suspense>
  );
}
