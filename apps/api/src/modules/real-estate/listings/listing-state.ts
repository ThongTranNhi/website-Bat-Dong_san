import { RealEstateError } from '../shared/real-estate-error.js';
import type {
  DecisionType,
  ListingRecord,
  ListingStatus,
  MemberListingStatus,
  RevisionRecord,
  RevisionStatus,
} from '../shared/listing-types.js';

// State machine của listing/revision. Hàm thuần: chỉ quyết định chuyển trạng thái nào hợp lệ;
// việc ghi database (có điều kiện, trong transaction) nằm ở repository.

type RevisionRef = Pick<RevisionRecord, 'id' | 'status' | 'revisionNumber'>;

export type EditPlan =
  | { kind: 'update-draft'; revisionId: string }
  | { kind: 'new-revision'; revisionNumber: number };

export interface DecisionPlan {
  revisionStatus: RevisionStatus;
  listingStatus: ListingStatus;
  /** Revision đang công khai sẽ chuyển SUPERSEDED (chỉ khi duyệt). */
  supersededRevisionId: string | null;
}

const DECIDED_REVISION_STATUSES: readonly RevisionStatus[] = [
  'APPROVED',
  'REJECTED',
  'CHANGES_REQUESTED',
];

function assertNotArchived(listing: ListingRecord): void {
  if (listing.status === 'ARCHIVED')
    throw new RealEstateError('LISTING_INVALID_STATE');
}

function hasApprovedVersion(listing: ListingRecord): boolean {
  return listing.currentApprovedRevisionId !== null;
}

/** Thời gian hiển thị của một lần duyệt hoặc gia hạn. */
export const LISTING_LIFETIME_DAYS = 30;
/** Được gia hạn khi tin đã hết hạn hoặc còn tối đa ngần này ngày. */
export const RENEW_WINDOW_DAYS = 3;
const DAY_MS = 86_400_000;

/** Tin có bản đã duyệt: giữ HIDDEN nếu thành viên đang ẩn, ngược lại PUBLISHED. */
function approvedStatus(listing: ListingRecord): ListingStatus {
  return listing.status === 'HIDDEN' ? 'HIDDEN' : 'PUBLISHED';
}

export function expiryFrom(now: Date): Date {
  return new Date(now.getTime() + LISTING_LIFETIME_DAYS * DAY_MS);
}

export function isExpired(listing: ListingRecord, now: Date): boolean {
  return (
    listing.expiresAt !== null &&
    listing.expiresAt.getTime() <= now.getTime() &&
    (listing.status === 'PUBLISHED' || listing.status === 'HIDDEN')
  );
}

/** Trạng thái hiển thị cho thành viên: tin đã duyệt quá hạn là EXPIRED. */
export function effectiveStatus(
  listing: ListingRecord,
  now: Date,
): MemberListingStatus {
  return isExpired(listing, now) ? 'EXPIRED' : listing.status;
}

/**
 * Revision DRAFT được sửa trực tiếp. Revision đã có quyết định thì tạo revision mới (bản công khai cũ,
 * nếu có, vẫn hiển thị). Revision đang chờ duyệt không được sửa.
 */
export function planEdit(
  listing: ListingRecord,
  latest: RevisionRef,
): EditPlan {
  assertNotArchived(listing);
  if (latest.status === 'DRAFT')
    return { kind: 'update-draft', revisionId: latest.id };
  if (latest.status === 'SUBMITTED')
    throw new RealEstateError('REVISION_LOCKED');
  if (DECIDED_REVISION_STATUSES.includes(latest.status)) {
    return { kind: 'new-revision', revisionNumber: latest.revisionNumber + 1 };
  }
  throw new RealEstateError('LISTING_INVALID_STATE');
}

/** Gửi revision DRAFT đi duyệt. Tin đang công khai giữ PUBLISHED cho đến khi bản mới được duyệt. */
export function planSubmit(
  listing: ListingRecord,
  latest: RevisionRef,
): { listingStatus: ListingStatus } {
  assertNotArchived(listing);
  if (latest.status !== 'DRAFT')
    throw new RealEstateError('LISTING_INVALID_STATE');
  return {
    listingStatus: hasApprovedVersion(listing)
      ? approvedStatus(listing)
      : 'PENDING_REVIEW',
  };
}

export function planDecision(
  listing: ListingRecord,
  revision: RevisionRef,
  decision: DecisionType,
): DecisionPlan {
  assertNotArchived(listing);
  if (revision.status !== 'SUBMITTED')
    throw new RealEstateError('LISTING_INVALID_STATE');

  if (decision === 'APPROVED') {
    return {
      revisionStatus: 'APPROVED',
      listingStatus: approvedStatus(listing),
      supersededRevisionId: listing.currentApprovedRevisionId,
    };
  }
  // Từ chối/yêu cầu sửa bản mới của tin đang công khai: bản đã duyệt trước đó vẫn hiển thị.
  const listingStatus: ListingStatus = hasApprovedVersion(listing)
    ? approvedStatus(listing)
    : decision;
  return {
    revisionStatus: decision,
    listingStatus,
    supersededRevisionId: null,
  };
}

/** Lưu trữ khi tin chưa lưu trữ và không có revision đang chờ duyệt (để không bỏ sót trong hàng chờ). */
export function canArchive(
  listing: ListingRecord,
  latest: RevisionRef,
): boolean {
  return listing.status !== 'ARCHIVED' && latest.status !== 'SUBMITTED';
}

/** Ẩn tin đang công khai (kể cả khi đang có bản cập nhật chờ duyệt). */
export function canHide(listing: ListingRecord): boolean {
  return listing.status === 'PUBLISHED' && hasApprovedVersion(listing);
}

export function canUnhide(listing: ListingRecord): boolean {
  return listing.status === 'HIDDEN' && hasApprovedVersion(listing);
}

/** Gia hạn tin đã duyệt khi đã hết hạn hoặc sắp hết hạn. */
export function canRenew(listing: ListingRecord, now: Date): boolean {
  if (listing.status !== 'PUBLISHED' && listing.status !== 'HIDDEN')
    return false;
  if (!hasApprovedVersion(listing) || listing.expiresAt === null) return false;
  return listing.expiresAt.getTime() - now.getTime() <= RENEW_WINDOW_DAYS * DAY_MS;
}

export function isPubliclyVisible(listing: ListingRecord, now: Date): boolean {
  return (
    listing.status === 'PUBLISHED' &&
    listing.currentApprovedRevisionId !== null &&
    !isExpired(listing, now)
  );
}
