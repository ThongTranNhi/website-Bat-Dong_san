import type {
  DecisionRecord,
  DecisionType,
  Direction,
  LegalStatus,
  ListingAggregate,
  ListingContent,
  ListingStatus,
  LocationLevel,
  PriceUnit,
  ReasonCode,
  RevisionRecord,
  RevisionStatus,
  TransactionType,
} from '../shared/listing-types.js';
import { CATEGORY_GROUP_WEB } from '../categories/categories.repository.js';
import type { PublicListingRecord } from './public-listings.query.js';

// Ánh xạ record → DTO. Mỗi DTO chỉ chứa trường được phép cho đối tượng xem tương ứng.

/** Feedback dành cho thành viên: không có ghi chú nội bộ hay thông tin người kiểm duyệt. */
export interface MemberFeedbackView {
  revisionNumber: number;
  decision: DecisionType;
  reasonCode: ReasonCode | null;
  memberFeedback: string | null;
  decidedAt: string;
}

export interface MemberListingSummary {
  id: string;
  status: ListingStatus;
  transactionType: TransactionType;
  slug: string | null;
  title: string | null;
  revisionNumber: number;
  revisionStatus: RevisionStatus;
  hasPendingRevision: boolean;
  updatedAt: string;
  latestFeedback: MemberFeedbackView | null;
}

export interface MemberListingDetail {
  id: string;
  status: ListingStatus;
  transactionType: TransactionType;
  slug: string | null;
  submittedAt: string | null;
  publishedAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  hasPendingRevision: boolean;
  /** Revision mới nhất (đang soạn, chờ duyệt hoặc vừa có quyết định), gồm cả dữ liệu nội bộ của chính thành viên. */
  workingRevision: {
    revisionNumber: number;
    status: RevisionStatus;
    isEditable: boolean;
    submittedAt: string | null;
    content: ListingContent;
  };
  /** Phiên bản đang công khai, nếu có. */
  publishedRevision: { revisionNumber: number; title: string | null } | null;
  latestFeedback: MemberFeedbackView | null;
}

const iso = (date: Date | null) => date?.toISOString() ?? null;

export function toMemberFeedback(
  decision: DecisionRecord | null,
): MemberFeedbackView | null {
  if (!decision) return null;
  return {
    revisionNumber: decision.revisionNumber,
    decision: decision.decision,
    reasonCode: decision.reasonCode,
    memberFeedback: decision.memberFeedback,
    decidedAt: decision.decidedAt.toISOString(),
  };
}

/** Tách phần nội dung khỏi record (bỏ id, trạng thái, thời gian). */
export function contentOf(revision: RevisionRecord): ListingContent {
  const {
    id: _id,
    listingId: _listing,
    revisionNumber: _number,
    status: _status,
    createdById: _creator,
    submittedAt: _submitted,
    createdAt: _created,
    updatedAt: _updated,
    ...content
  } = revision;
  return content;
}

export function toMemberSummary({
  listing,
  latestRevision,
  latestDecision,
}: ListingAggregate): MemberListingSummary {
  return {
    id: listing.id,
    status: listing.status,
    transactionType: listing.transactionType,
    slug: listing.slug,
    title: latestRevision.title,
    revisionNumber: latestRevision.revisionNumber,
    revisionStatus: latestRevision.status,
    hasPendingRevision: latestRevision.status === 'SUBMITTED',
    updatedAt: listing.updatedAt.toISOString(),
    latestFeedback: toMemberFeedback(latestDecision),
  };
}

export function toMemberDetail({
  listing,
  latestRevision,
  approvedRevision,
  latestDecision,
}: ListingAggregate): MemberListingDetail {
  return {
    id: listing.id,
    status: listing.status,
    transactionType: listing.transactionType,
    slug: listing.slug,
    submittedAt: iso(listing.submittedAt),
    publishedAt: iso(listing.publishedAt),
    archivedAt: iso(listing.archivedAt),
    createdAt: listing.createdAt.toISOString(),
    updatedAt: listing.updatedAt.toISOString(),
    hasPendingRevision: latestRevision.status === 'SUBMITTED',
    workingRevision: {
      revisionNumber: latestRevision.revisionNumber,
      status: latestRevision.status,
      isEditable:
        listing.status !== 'ARCHIVED' && latestRevision.status !== 'SUBMITTED',
      submittedAt: iso(latestRevision.submittedAt),
      content: contentOf(latestRevision),
    },
    publishedRevision: approvedRevision
      ? {
          revisionNumber: approvedRevision.revisionNumber,
          title: approvedRevision.title,
        }
      : null,
    latestFeedback: toMemberFeedback(latestDecision),
  };
}

/** Vị trí ghim bản đồ công khai (gần đúng, do doanh nghiệp đặt), không phải tọa độ thật của tài sản. */
export interface PublicMapPin {
  lat: number;
  lng: number;
}

/** Chuyên viên của doanh nghiệp phụ trách tin. Không phải chủ nhà. */
export interface PublicAdvisor {
  name: string;
  phone: string;
  title: string | null;
  avatarUrl: string | null;
}

/** Đủ dữ liệu để website dựng thẻ tin, ghim bản đồ và cửa sổ chi tiết mà không cần gọi thêm. */
export interface PublicListingSummary {
  slug: string;
  code: string | null;
  title: string;
  description: string;
  transactionType: TransactionType;
  price: { amount: number | null; unit: PriceUnit; isNegotiable: boolean };
  area: number;
  bedrooms: number | null;
  bathrooms: number | null;
  publicAddress: string;
  projectName: string | null;
  highlights: string | null;
  legalNote: string | null;
  badge: string | null;
  isVerified: boolean;
  photoUrls: string[];
  map: PublicMapPin | null;
  advisor: PublicAdvisor | null;
  category: { slug: string; name: string; group: string; groupLabel: string };
  locations: { level: LocationLevel; slug: string; name: string }[];
  publishedAt: string;
}

export interface PublicListingDetail extends PublicListingSummary {
  floors: number | null;
  frontage: number | null;
  direction: Direction | null;
  legalStatus: LegalStatus;
}

export function toPublicSummary(
  record: PublicListingRecord,
): PublicListingSummary {
  const group = CATEGORY_GROUP_WEB[record.category.group];
  return {
    slug: record.slug,
    code: record.code,
    title: record.title,
    description: record.description,
    transactionType: record.transactionType,
    price: {
      amount: record.priceAmount,
      unit: record.priceUnit,
      isNegotiable: record.isNegotiable,
    },
    area: record.area,
    bedrooms: record.bedrooms,
    bathrooms: record.bathrooms,
    publicAddress: record.publicAddress,
    projectName: record.projectName,
    highlights: record.highlights,
    legalNote: record.legalNote,
    badge: record.badge,
    isVerified: record.isVerified,
    photoUrls: record.photoUrls,
    map: record.map,
    advisor: record.advisor,
    category: {
      slug: record.category.slug,
      name: record.category.name,
      group: group.slug,
      groupLabel: group.label,
    },
    locations: record.locations,
    publishedAt: record.publishedAt.toISOString(),
  };
}

export function toPublicDetail(
  record: PublicListingRecord,
): PublicListingDetail {
  return {
    ...toPublicSummary(record),
    floors: record.floors,
    frontage: record.frontage,
    direction: record.direction,
    legalStatus: record.legalStatus,
  };
}
