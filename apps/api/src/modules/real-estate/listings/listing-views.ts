import type {
  DecisionRecord,
  DecisionType,
  Direction,
  LegalStatus,
  ListingAggregate,
  ListingContent,
  LocationLevel,
  MemberListingStatus,
  PriceUnit,
  ReasonCode,
  RevisionRecord,
  RevisionStatus,
  TransactionType,
} from '../shared/listing-types.js';
import { CATEGORY_GROUP_WEB } from '../categories/categories.repository.js';
import type { MediaView } from '../media/listing-media.service.js';
import {
  canHide,
  canRenew,
  canUnhide,
  effectiveStatus,
} from './listing-state.js';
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

/** Thao tác thành viên được làm với tin ở trạng thái hiện tại (giao diện dùng để bật/tắt nút). */
export interface MemberListingActions {
  canEdit: boolean;
  canSubmit: boolean;
  canArchive: boolean;
  canHide: boolean;
  canUnhide: boolean;
  canRenew: boolean;
}

export interface MemberListingSummary {
  id: string;
  /** Trạng thái hiển thị; EXPIRED khi tin đã duyệt quá hạn. */
  status: MemberListingStatus;
  transactionType: TransactionType;
  slug: string | null;
  title: string | null;
  /** Ảnh thu nhỏ của ảnh đại diện (URL ký), nếu có. */
  coverUrl: string | null;
  priceAmount: number | null;
  area: number | null;
  publishedAt: string | null;
  expiresAt: string | null;
  actions: MemberListingActions;
  revisionNumber: number;
  revisionStatus: RevisionStatus;
  hasPendingRevision: boolean;
  updatedAt: string;
  latestFeedback: MemberFeedbackView | null;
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
  actions: MemberListingActions;
  /** Kho ảnh của tin (URL ký hết hạn sau ít phút); thứ tự hiển thị nằm ở workingRevision.content.mediaIds. */
  media: MediaView[];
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

export function memberActions(
  { listing, latestRevision }: ListingAggregate,
  now: Date,
): MemberListingActions {
  const archived = listing.status === 'ARCHIVED';
  const pending = latestRevision.status === 'SUBMITTED';
  return {
    canEdit: !archived && !pending,
    canSubmit: !archived && latestRevision.status === 'DRAFT',
    canArchive: !archived && !pending,
    canHide: canHide(listing),
    canUnhide: canUnhide(listing),
    canRenew: canRenew(listing, now),
  };
}

export function toMemberSummary(
  aggregate: ListingAggregate,
  now: Date,
  coverUrl: string | null = null,
): MemberListingSummary {
  const { listing, latestRevision, latestDecision } = aggregate;
  return {
    id: listing.id,
    status: effectiveStatus(listing, now),
    transactionType: listing.transactionType,
    slug: listing.slug,
    title: latestRevision.title,
    coverUrl,
    priceAmount: latestRevision.priceAmount,
    area: latestRevision.area,
    publishedAt: iso(listing.publishedAt),
    expiresAt: iso(listing.expiresAt),
    actions: memberActions(aggregate, now),
    revisionNumber: latestRevision.revisionNumber,
    revisionStatus: latestRevision.status,
    hasPendingRevision: latestRevision.status === 'SUBMITTED',
    updatedAt: listing.updatedAt.toISOString(),
    latestFeedback: toMemberFeedback(latestDecision),
  };
}

export function toMemberDetail(
  aggregate: ListingAggregate,
  now: Date,
  media: MediaView[] = [],
): MemberListingDetail {
  const { listing, latestRevision, approvedRevision, latestDecision } =
    aggregate;
  return {
    id: listing.id,
    status: effectiveStatus(listing, now),
    transactionType: listing.transactionType,
    slug: listing.slug,
    submittedAt: iso(listing.submittedAt),
    publishedAt: iso(listing.publishedAt),
    archivedAt: iso(listing.archivedAt),
    expiresAt: iso(listing.expiresAt),
    createdAt: listing.createdAt.toISOString(),
    updatedAt: listing.updatedAt.toISOString(),
    hasPendingRevision: latestRevision.status === 'SUBMITTED',
    actions: memberActions(aggregate, now),
    media,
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
