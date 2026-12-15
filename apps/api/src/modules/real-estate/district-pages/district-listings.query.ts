import type { PriceUnit } from '../shared/listing-types.js';

/** Trang quận của website có dữ liệu tin. */
export const DISTRICT_PAGE_SLUGS = [
  'thao-dien',
  'thu-thiem',
  'phu-my-hung',
  'quan-1',
] as const;
export type DistrictPageSlug = (typeof DISTRICT_PAGE_SLUGS)[number];

/**
 * Một tin trên trang quận: nội dung công khai của revision đã duyệt cộng thông tin xếp đặt của
 * trang quận. Cố ý không có địa chỉ đầy đủ, tọa độ thật, thông tin chủ nhà hay dữ liệu kiểm duyệt.
 */
export interface DistrictListingRecord {
  slug: string;
  code: string | null;
  isVerified: boolean;
  title: string;
  projectName: string | null;
  address: string;
  priceAmount: number | null;
  priceUnit: PriceUnit;
  bedrooms: number | null;
  bathrooms: number | null;
  area: number;
  photoUrls: string[];
  /** Vị trí bản đồ công khai (gần đúng), không phải tọa độ thật của tài sản. */
  map: { lat: number; lng: number } | null;
  sortOrder: number;
  typeLabel: string;
  has3dTour: boolean;
  isFeatured: boolean;
}

/** Port đọc tin của trang quận: chỉ tin PUBLISHED có revision đã duyệt và xếp đặt đang bật. */
export abstract class DistrictListingsQuery {
  /** Theo thứ tự của trang quận. */
  abstract listByDistrict(
    district: DistrictPageSlug,
  ): Promise<DistrictListingRecord[]>;
}
