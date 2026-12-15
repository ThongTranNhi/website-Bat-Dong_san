import type { Metadata } from 'next';
import { Suspense } from 'react';
import { MyListings } from '@/features/listings/MyListings';

export const metadata: Metadata = { title: 'Tin đăng của tôi — Asteria Property' };

export default function MyListingsPage() {
  return (
    <Suspense>
      <MyListings />
    </Suspense>
  );
}
