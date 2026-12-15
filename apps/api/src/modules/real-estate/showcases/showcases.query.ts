import type { PriceUnit, TransactionType } from '../shared/listing-types.js';

/** Nhãn trên ảnh thẻ của bộ sưu tập. `kind` quyết định màu nhãn trên website. */
export const SHOWCASE_BADGE_KINDS = [
  'verified',
  'exclusive',
  'price',
  'delivered',
  'rent',
  'furnish',
] as const;
export type ShowcaseBadgeKind = (typeof SHOWCASE_BADGE_KINDS)[number];

export interface ShowcaseBadge {
  kind: ShowcaseBadgeKind;
  label: string;
}

/** Chuyên viên của doanh nghiệp phụ trách tin. Không phải chủ nhà. */
export interface ShowcaseAdvisor {
  name: string;
  phone: string;
  title: string | null;
  avatarUrl: string | null;
}

/**
 * Một tin trong bộ sưu tập: nội dung công khai của revision đã duyệt cộng phần trình bày của
 * bộ sưu tập. Cố ý không có địa chỉ đầy đủ, tọa độ, thông tin chủ nhà hay dữ liệu kiểm duyệt.
 */
export interface ShowcaseRecord {
  slug: string;
  transactionType: TransactionType;
  title: string;
  /** Địa chỉ công khai của revision đã duyệt. */
  address: string;
  /** Mô tả của revision; các đoạn cách nhau bằng một dòng trống. */
  description: string;
  priceAmount: number | null;
  priceUnit: PriceUnit;
  legalNote: string | null;
  photoUrls: string[];
  advisor: ShowcaseAdvisor | null;
  sortOrder: number;
  developerName: string;
  priceText: string;
  pricePerSqmText: string;
  salesStatus: string;
  promo: string;
  policy: string;
  areaText: string;
  roomsText: string;
  viewText: string;
  doorText: string;
  furnishText: string;
  floorText: string;
  feeText: string;
  amenities: string[];
  floorplanUrl: string | null;
  cardImageUrl: string;
  cardBadges: ShowcaseBadge[];
  cardPhotoCount: number | null;
  cardSpecs: string[];
}

/** Port đọc bộ sưu tập công khai: chỉ tin PUBLISHED có revision đã duyệt và showcase đang bật. */
export abstract class ShowcasesQuery {
  /** Theo thứ tự của bộ sưu tập. Bộ sưu tập không tồn tại trả về danh sách rỗng. */
  abstract listCollection(collection: string): Promise<ShowcaseRecord[]>;
}
