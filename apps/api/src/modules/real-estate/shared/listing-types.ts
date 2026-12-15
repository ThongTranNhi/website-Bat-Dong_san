// Kiểu domain của Real Estate, độc lập với Prisma. Giá trị enum trùng với enum trong database.

export const TRANSACTION_TYPES = ['SALE', 'RENT'] as const;
export const PRICE_UNITS = ['TOTAL', 'PER_MONTH'] as const;
export const LEGAL_STATUSES = [
  'PINK_BOOK',
  'SALE_CONTRACT',
  'PENDING_BOOK',
  'OTHER',
] as const;
export const DIRECTIONS = [
  'NORTH',
  'NORTH_EAST',
  'EAST',
  'SOUTH_EAST',
  'SOUTH',
  'SOUTH_WEST',
  'WEST',
  'NORTH_WEST',
] as const;
export const LOCATION_LEVELS = ['PROVINCE', 'DISTRICT', 'WARD'] as const;
export const LISTING_STATUSES = [
  'DRAFT',
  'PENDING_REVIEW',
  'CHANGES_REQUESTED',
  'REJECTED',
  'PUBLISHED',
  'HIDDEN',
  'ARCHIVED',
] as const;
/** Trạng thái thành viên thấy: EXPIRED được suy ra từ expiresAt (không lưu trong database). */
export const MEMBER_LISTING_STATUSES = [...LISTING_STATUSES, 'EXPIRED'] as const;
export const LOCATION_VISIBILITIES = ['EXACT', 'APPROXIMATE'] as const;
export const REVISION_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'APPROVED',
  'REJECTED',
  'CHANGES_REQUESTED',
  'SUPERSEDED',
] as const;
export const DECISION_TYPES = [
  'APPROVED',
  'REJECTED',
  'CHANGES_REQUESTED',
] as const;
export const REASON_CODES = [
  'INCOMPLETE_INFORMATION',
  'INACCURATE_INFORMATION',
  'INVALID_LEGAL_DOCUMENTS',
  'CONTACT_INFO_IN_CONTENT',
  'PROHIBITED_CONTENT',
  'DUPLICATE_LISTING',
  'PRICE_UNREALISTIC',
  'OTHER',
] as const;

export type TransactionType = (typeof TRANSACTION_TYPES)[number];
export type PriceUnit = (typeof PRICE_UNITS)[number];
export type LegalStatus = (typeof LEGAL_STATUSES)[number];
export type Direction = (typeof DIRECTIONS)[number];
export type LocationLevel = (typeof LOCATION_LEVELS)[number];
export type ListingStatus = (typeof LISTING_STATUSES)[number];
export type MemberListingStatus = (typeof MEMBER_LISTING_STATUSES)[number];
export type LocationVisibility = (typeof LOCATION_VISIBILITIES)[number];
export type RevisionStatus = (typeof REVISION_STATUSES)[number];
export type DecisionType = (typeof DECISION_TYPES)[number];
export type ReasonCode = (typeof REASON_CODES)[number];

/** Nội dung sửa được của một revision. Trường null nghĩa là chưa nhập (chỉ hợp lệ khi còn DRAFT). */
export interface ListingContent {
  // Công khai
  title: string | null;
  description: string | null;
  priceAmount: number | null;
  priceUnit: PriceUnit;
  isNegotiable: boolean;
  categoryId: string;
  locationId: string;
  publicAddress: string | null;
  area: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  floors: number | null;
  frontage: number | null;
  direction: Direction | null;
  legalStatus: LegalStatus | null;
  /** Ảnh theo thứ tự hiển thị (id trong kho ảnh của tin); phần tử đầu là ảnh đại diện. */
  mediaIds: string[];
  /** Ghim bản đồ công khai đúng tọa độ hay lệch khoảng 300 m. */
  locationVisibility: LocationVisibility;
  // Nội bộ: chỉ thành viên sở hữu và nhân viên kiểm duyệt thấy
  fullAddress: string | null;
  latitude: number | null;
  longitude: number | null;
  ownerName: string | null;
  ownerPhone: string | null;
  viewingNote: string | null;
  noteForStaff: string | null;
}

export interface RevisionRecord extends ListingContent {
  id: string;
  listingId: string;
  revisionNumber: number;
  status: RevisionStatus;
  createdById: string;
  submittedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ListingRecord {
  id: string;
  propertyId: string;
  memberId: string;
  transactionType: TransactionType;
  status: ListingStatus;
  slug: string | null;
  currentApprovedRevisionId: string | null;
  submittedAt: Date | null;
  publishedAt: Date | null;
  rejectedAt: Date | null;
  archivedAt: Date | null;
  /** Hết hạn hiển thị; null = không hết hạn. */
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Ảnh trong kho ảnh của tin (đã chuẩn hóa WebP, bỏ metadata). */
export interface MediaRecord {
  id: string;
  listingId: string;
  uploadedBy: string;
  storageKey: string;
  thumbKey: string;
  contentType: string;
  width: number;
  height: number;
  sizeBytes: number;
  sha256: string;
  createdAt: Date;
  deletedAt: Date | null;
}

export interface ChecklistEntry {
  code: string;
  passed: boolean;
  note?: string;
}

export interface DecisionRecord {
  id: string;
  revisionId: string;
  revisionNumber: number;
  moderatorId: string;
  decision: DecisionType;
  reasonCode: ReasonCode | null;
  checklist: ChecklistEntry[];
  /** Nội bộ: không bao giờ trả cho thành viên hay public. */
  internalNote: string | null;
  memberFeedback: string | null;
  decidedAt: Date;
}

/** Tin của thành viên kèm revision mới nhất, revision đang công khai và quyết định gần nhất. */
export interface ListingAggregate {
  listing: ListingRecord;
  latestRevision: RevisionRecord;
  approvedRevision: RevisionRecord | null;
  latestDecision: DecisionRecord | null;
}

export interface Page<TItem> {
  items: TItem[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export function toPage<TItem>(
  items: TItem[],
  totalItems: number,
  page: number,
  pageSize: number,
): Page<TItem> {
  return {
    items,
    page,
    pageSize,
    totalItems,
    totalPages: Math.max(1, Math.ceil(totalItems / pageSize)),
  };
}
