import type { Metadata } from 'next';
import { Suspense } from 'react';
import { VerificationCenter } from '@/features/account/VerificationCenter';

export const metadata: Metadata = { title: 'Xác minh tài khoản — Asteria Property' };

export default function VerificationPage() {
  return (
    <Suspense>
      <VerificationCenter />
    </Suspense>
  );
}
