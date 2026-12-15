import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ListingWizard } from '@/features/listings/ListingWizard';

export const metadata: Metadata = { title: 'Sửa tin đăng — Asteria Property' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function EditListingPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { buoc?: string };
}) {
  if (!UUID.test(params.id)) notFound();
  const step = Number(searchParams.buoc);
  return <ListingWizard key={params.id} listingId={params.id} initialStep={Number.isInteger(step) ? step : 1} />;
}
