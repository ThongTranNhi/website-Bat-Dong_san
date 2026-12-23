import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ListingWizard } from '@/features/listings/ListingWizard';

export const metadata: Metadata = { title: 'Sửa tin đăng — Asteria Property' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Next 15: params và searchParams là Promise.
export default async function EditListingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ buoc?: string }>;
}) {
  const { id } = await params;
  const { buoc } = await searchParams;
  if (!UUID.test(id)) notFound();
  const step = Number(buoc);
  return <ListingWizard key={id} listingId={id} initialStep={Number.isInteger(step) ? step : 1} />;
}
