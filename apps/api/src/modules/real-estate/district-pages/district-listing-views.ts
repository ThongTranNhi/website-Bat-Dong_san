import type { PriceUnit } from '../shared/listing-types.js';
import type { DistrictListingRecord } from './district-listings.query.js';

/** Tin trên trang quận như API công khai trả về: đủ để website dựng thẻ, ghim bản đồ và bộ lọc. */
export interface DistrictListingView {
  slug: string;
  code: string | null;
  title: string;
  projectName: string | null;
  type: string;
  address: string;
  price: { amount: number | null; unit: PriceUnit };
  bedrooms: number | null;
  bathrooms: number | null;
  area: number;
  imageUrl: string | null;
  map: { lat: number; lng: number } | null;
  has3dTour: boolean;
  isFeatured: boolean;
  isVerified: boolean;
  order: number;
}

export function toDistrictListingView(
  record: DistrictListingRecord,
): DistrictListingView {
  return {
    slug: record.slug,
    code: record.code,
    title: record.title,
    projectName: record.projectName,
    type: record.typeLabel,
    address: record.address,
    price: { amount: record.priceAmount, unit: record.priceUnit },
    bedrooms: record.bedrooms,
    bathrooms: record.bathrooms,
    area: record.area,
    imageUrl: record.photoUrls[0] ?? null,
    map: record.map,
    has3dTour: record.has3dTour,
    isFeatured: record.isFeatured,
    isVerified: record.isVerified,
    order: record.sortOrder,
  };
}
