import type {
  ListingContent,
  PriceUnit,
  TransactionType,
} from '../shared/listing-types.js';

/** Bán: giá tổng; cho thuê: giá mỗi tháng. Suy ra từ loại giao dịch, người dùng không tự chọn. */
export function priceUnitFor(transactionType: TransactionType): PriceUnit {
  return transactionType === 'RENT' ? 'PER_MONTH' : 'TOTAL';
}

export function emptyContent(input: {
  categoryId: string;
  locationId: string;
  transactionType: TransactionType;
}): ListingContent {
  return {
    title: null,
    description: null,
    priceAmount: null,
    priceUnit: priceUnitFor(input.transactionType),
    isNegotiable: false,
    categoryId: input.categoryId,
    locationId: input.locationId,
    publicAddress: null,
    area: null,
    bedrooms: null,
    bathrooms: null,
    floors: null,
    frontage: null,
    direction: null,
    legalStatus: null,
    mediaIds: [],
    locationVisibility: 'APPROXIMATE',
    fullAddress: null,
    latitude: null,
    longitude: null,
    ownerName: null,
    ownerPhone: null,
    viewingNote: null,
    noteForStaff: null,
  };
}

/** Trường thành viên được sửa (priceUnit suy ra từ loại giao dịch nên không có ở đây). */
export type ListingContentPatch = Partial<Omit<ListingContent, 'priceUnit'>>;

/**
 * Danh sách cố định các trường thành viên được sửa. Bản vá chỉ được đọc theo danh sách này (không theo khóa của
 * object đầu vào), nên khóa lạ như `__proto__` hay `constructor` không bao giờ được ghi, kể cả khi lớp validate bị bỏ qua.
 */
export const CONTENT_PATCH_KEYS = [
  'title', 'description', 'priceAmount', 'isNegotiable', 'categoryId', 'locationId', 'publicAddress',
  'area', 'bedrooms', 'bathrooms', 'floors', 'frontage', 'direction', 'legalStatus', 'mediaIds',
  'locationVisibility', 'fullAddress', 'latitude', 'longitude', 'ownerName', 'ownerPhone', 'viewingNote',
  'noteForStaff',
] as const satisfies readonly (keyof ListingContentPatch)[];

// Biên dịch lỗi nếu ListingContent thêm trường mà danh sách trên chưa có.
type MissingPatchKey = Exclude<keyof ListingContentPatch, (typeof CONTENT_PATCH_KEYS)[number]>;
type AssertTrue<T extends true> = T;
export type AllPatchKeysListed = AssertTrue<[MissingPatchKey] extends [never] ? true : false>;

/** Áp dụng bản vá: chỉ đổi trường có mặt trong patch; `null` xóa giá trị. */
export function applyContentPatch(
  current: ListingContent,
  patch: ListingContentPatch,
): ListingContent {
  const next: ListingContent = { ...current };
  for (const key of CONTENT_PATCH_KEYS) {
    if (!Object.hasOwn(patch, key)) continue;
    const value = patch[key];
    if (value !== undefined) Object.assign(next, { [key]: value });
  }
  return next;
}

/** Số ảnh tối thiểu/tối đa của một tin khi gửi duyệt. */
export const MIN_PHOTOS = 3;
export const MAX_PHOTOS = 20;

function isBlank(value: string | null): boolean {
  return value === null || value.trim().length === 0;
}

/**
 * Trường bắt buộc trước khi gửi duyệt. Phần cột phải khớp với check constraint
 * listing_revisions_submitted_complete_chk (migration real_estate_core); vị trí trên bản đồ và
 * số ảnh tối thiểu chỉ kiểm tra ở đây (ảnh nằm ở bảng listing_revision_media).
 */
export function findMissingFields(content: ListingContent): string[] {
  const missing: string[] = [];
  if (isBlank(content.title)) missing.push('title');
  if (isBlank(content.description)) missing.push('description');
  if (content.priceAmount === null && !content.isNegotiable)
    missing.push('priceAmount');
  if (content.area === null) missing.push('area');
  if (content.legalStatus === null) missing.push('legalStatus');
  if (isBlank(content.publicAddress)) missing.push('publicAddress');
  if (content.latitude === null || content.longitude === null)
    missing.push('location');
  if (content.mediaIds.length < MIN_PHOTOS) missing.push('photos');
  if (isBlank(content.fullAddress)) missing.push('fullAddress');
  if (isBlank(content.ownerName)) missing.push('ownerName');
  if (isBlank(content.ownerPhone)) missing.push('ownerPhone');
  return missing;
}
