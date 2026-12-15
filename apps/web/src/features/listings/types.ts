// Kiểu dữ liệu trả về từ API tin đăng của thành viên (khớp với apps/api listing-views.ts).

export type TransactionType = 'SALE' | 'RENT';
export type LegalStatus = 'PINK_BOOK' | 'SALE_CONTRACT' | 'PENDING_BOOK' | 'OTHER';
export type Direction = 'NORTH' | 'NORTH_EAST' | 'EAST' | 'SOUTH_EAST' | 'SOUTH' | 'SOUTH_WEST' | 'WEST' | 'NORTH_WEST';
export type LocationVisibility = 'EXACT' | 'APPROXIMATE';
export type MemberListingStatus =
  | 'DRAFT'
  | 'PENDING_REVIEW'
  | 'CHANGES_REQUESTED'
  | 'REJECTED'
  | 'PUBLISHED'
  | 'HIDDEN'
  | 'ARCHIVED'
  | 'EXPIRED';
export type RevisionStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'CHANGES_REQUESTED' | 'SUPERSEDED';

export interface ListingContent {
  title: string | null;
  description: string | null;
  priceAmount: number | null;
  priceUnit: 'TOTAL' | 'PER_MONTH';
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
  mediaIds: string[];
  locationVisibility: LocationVisibility;
  fullAddress: string | null;
  latitude: number | null;
  longitude: number | null;
  ownerName: string | null;
  ownerPhone: string | null;
  viewingNote: string | null;
  noteForStaff: string | null;
}

export type ListingPatch = Partial<Omit<ListingContent, 'priceUnit'>>;

export interface MediaView {
  id: string;
  url: string | null;
  thumbUrl: string | null;
  width: number;
  height: number;
  createdAt: string;
}

export interface ListingActions {
  canEdit: boolean;
  canSubmit: boolean;
  canArchive: boolean;
  canHide: boolean;
  canUnhide: boolean;
  canRenew: boolean;
}

export interface MemberFeedback {
  revisionNumber: number;
  decision: 'APPROVED' | 'REJECTED' | 'CHANGES_REQUESTED';
  reasonCode: string | null;
  memberFeedback: string | null;
  decidedAt: string;
}

export interface MemberListingDetail {
  id: string;
  status: MemberListingStatus;
  transactionType: TransactionType;
  slug: string | null;
  submittedAt: string | null;
  publishedAt: string | null;
  archivedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  hasPendingRevision: boolean;
  actions: ListingActions;
  media: MediaView[];
  workingRevision: {
    revisionNumber: number;
    status: RevisionStatus;
    isEditable: boolean;
    submittedAt: string | null;
    content: ListingContent;
  };
  publishedRevision: { revisionNumber: number; title: string | null } | null;
  latestFeedback: MemberFeedback | null;
}

export interface MemberListingSummary {
  id: string;
  status: MemberListingStatus;
  transactionType: TransactionType;
  slug: string | null;
  title: string | null;
  coverUrl: string | null;
  priceAmount: number | null;
  area: number | null;
  publishedAt: string | null;
  expiresAt: string | null;
  actions: ListingActions;
  revisionNumber: number;
  revisionStatus: RevisionStatus;
  hasPendingRevision: boolean;
  updatedAt: string;
  latestFeedback: MemberFeedback | null;
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  allowedTransactionTypes: TransactionType[];
  group: 'ban' | 'thue' | 'du-an';
  groupLabel: string;
}

export interface LocationOption {
  id: string;
  name: string;
  level: 'PROVINCE' | 'DISTRICT' | 'WARD';
  parentId: string | null;
}

export interface GeocodeResult {
  label: string;
  lat: number;
  lng: number;
}
