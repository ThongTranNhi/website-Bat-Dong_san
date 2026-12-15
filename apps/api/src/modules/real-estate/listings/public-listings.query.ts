import type {
  Direction,
  LegalStatus,
  LocationLevel,
  Page,
  PriceUnit,
  TransactionType,
} from '../shared/listing-types.js';
import type { CategoryGroup } from '../categories/categories.repository.js';

export const PUBLIC_LISTING_SORTS = [
  'newest',
  'price_asc',
  'price_desc',
  'area_desc',
] as const;
export type PublicListingSort = (typeof PUBLIC_LISTING_SORTS)[number];

export interface PublicListingFilter {
  categorySlug?: string;
  /** Nhóm danh mục của website: bán, cho thuê hoặc dự án. */
  categoryGroup?: CategoryGroup;
  /** Lọc theo tỉnh, quận hoặc phường; gồm cả các cấp con. */
  locationId?: string;
  transactionType?: TransactionType;
  minPrice?: number;
  maxPrice?: number;
  minArea?: number;
  maxArea?: number;
  sort: PublicListingSort;
  page: number;
  pageSize: number;
}

/**
 * Dữ liệu công khai của một tin, lấy từ revision đã duyệt. Cố ý không có id thành viên, property,
 * địa chỉ đầy đủ, tọa độ, thông tin chủ nhà hay dữ liệu kiểm duyệt.
 */
export interface PublicListingRecord {
  slug: string;
  transactionType: TransactionType;
  publishedAt: Date;
  title: string;
  description: string;
  priceAmount: number | null;
  priceUnit: PriceUnit;
  isNegotiable: boolean;
  publicAddress: string;
  area: number;
  bedrooms: number | null;
  bathrooms: number | null;
  floors: number | null;
  frontage: number | null;
  direction: Direction | null;
  legalStatus: LegalStatus;
  category: { slug: string; name: string; group: CategoryGroup };
  /** Mã tin hiển thị trên website (không duy nhất). */
  code: string | null;
  badge: string | null;
  isVerified: boolean;
  projectName: string | null;
  highlights: string | null;
  legalNote: string | null;
  photoUrls: string[];
  /** Vị trí bản đồ công khai (gần đúng), không phải tọa độ thật của tài sản. */
  map: { lat: number; lng: number } | null;
  /** Chuyên viên của doanh nghiệp phụ trách tin; không phải chủ nhà. */
  advisor: {
    name: string;
    phone: string;
    title: string | null;
    avatarUrl: string | null;
  } | null;
  /** Từ cấp cao nhất (tỉnh) tới cấp thấp nhất. */
  locations: { level: LocationLevel; slug: string; name: string }[];
}

/** Port đọc tin công khai: chỉ tin PUBLISHED, chỉ dữ liệu của revision đã duyệt. */
export abstract class PublicListingsQuery {
  abstract list(
    filter: PublicListingFilter,
  ): Promise<Page<PublicListingRecord>>;
  abstract findBySlug(slug: string): Promise<PublicListingRecord | null>;
}
