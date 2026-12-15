import type { Metadata } from 'next';
import { ListingWizard } from '@/features/listings/ListingWizard';

export const metadata: Metadata = { title: 'Đăng tin mới — Asteria Property' };

export default function NewListingPage() {
  return <ListingWizard />;
}
