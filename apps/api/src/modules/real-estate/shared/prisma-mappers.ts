import { Prisma } from '../../../generated/prisma/client.js';
import type {
  ListingRevision as PrismaRevision,
  Listing as PrismaListing,
  ModerationDecision as PrismaDecision,
} from '../../../generated/prisma/client.js';
import { checklistSchema } from '../moderation/checklist.js';
import type {
  ChecklistEntry,
  DecisionRecord,
  ListingContent,
  ListingRecord,
  RevisionRecord,
} from './listing-types.js';

// Chuyển đổi giữa record Prisma và kiểu domain. Decimal/BigInt được đổi sang number:
// diện tích, tọa độ có tối đa 2–6 chữ số thập phân; giá giới hạn 10^15 VND, nằm trong vùng an toàn của number.

function toNumber(value: Prisma.Decimal | bigint | null): number | null {
  return value === null ? null : Number(value.toString());
}

export function toListingRecord(listing: PrismaListing): ListingRecord {
  return {
    id: listing.id,
    propertyId: listing.propertyId,
    memberId: listing.memberId,
    transactionType: listing.transactionType,
    status: listing.status,
    slug: listing.slug,
    currentApprovedRevisionId: listing.currentApprovedRevisionId,
    submittedAt: listing.submittedAt,
    publishedAt: listing.publishedAt,
    rejectedAt: listing.rejectedAt,
    archivedAt: listing.archivedAt,
    expiresAt: listing.expiresAt,
    createdAt: listing.createdAt,
    updatedAt: listing.updatedAt,
  };
}

/** Include bắt buộc khi đọc revision: ảnh theo thứ tự hiển thị. */
export const REVISION_MEDIA_INCLUDE = {
  media: {
    orderBy: { position: 'asc' },
    select: { mediaId: true },
  },
} satisfies Prisma.ListingRevisionInclude;

export type RevisionWithMedia = PrismaRevision & {
  media: { mediaId: string }[];
};

export function toRevisionRecord(revision: RevisionWithMedia): RevisionRecord {
  return {
    id: revision.id,
    listingId: revision.listingId,
    revisionNumber: revision.revisionNumber,
    status: revision.status,
    title: revision.title,
    description: revision.description,
    priceAmount: toNumber(revision.priceAmount),
    priceUnit: revision.priceUnit ?? 'TOTAL',
    isNegotiable: revision.isNegotiable,
    categoryId: revision.categoryId,
    locationId: revision.locationId,
    publicAddress: revision.publicAddress,
    area: toNumber(revision.area),
    bedrooms: revision.bedrooms,
    bathrooms: revision.bathrooms,
    floors: revision.floors,
    frontage: toNumber(revision.frontage),
    direction: revision.direction,
    legalStatus: revision.legalStatus,
    mediaIds: revision.media.map((item) => item.mediaId),
    locationVisibility: revision.locationVisibility,
    fullAddress: revision.fullAddress,
    latitude: toNumber(revision.latitude),
    longitude: toNumber(revision.longitude),
    ownerName: revision.ownerName,
    ownerPhone: revision.ownerPhone,
    viewingNote: revision.viewingNote,
    noteForStaff: revision.noteForStaff,
    createdById: revision.createdById,
    submittedAt: revision.submittedAt,
    createdAt: revision.createdAt,
    updatedAt: revision.updatedAt,
  };
}

/** Checklist trong database luôn được ghi qua schema; nếu dữ liệu cũ không hợp lệ thì trả rỗng. */
function parseChecklist(value: Prisma.JsonValue): ChecklistEntry[] {
  const parsed = checklistSchema.safeParse(value);
  return parsed.success ? parsed.data : [];
}

export function toDecisionRecord(
  decision: PrismaDecision & { revision: { revisionNumber: number } },
): DecisionRecord {
  return {
    id: decision.id,
    revisionId: decision.revisionId,
    revisionNumber: decision.revision.revisionNumber,
    moderatorId: decision.moderatorId,
    decision: decision.decision,
    reasonCode: decision.reasonCode,
    checklist: parseChecklist(decision.checklist),
    internalNote: decision.internalNote,
    memberFeedback: decision.memberFeedback,
    decidedAt: decision.decidedAt,
  };
}

export function toChecklistJson(
  checklist: readonly ChecklistEntry[],
): Prisma.InputJsonValue {
  return checklist.map(({ code, passed, note }) =>
    note === undefined ? { code, passed } : { code, passed, note },
  );
}

/** Dữ liệu ghi cho các cột nội dung của listing_revisions (ảnh ghi riêng vào listing_revision_media). */
export function toRevisionContentData(content: ListingContent) {
  return {
    title: content.title,
    description: content.description,
    priceAmount:
      content.priceAmount === null ? null : BigInt(content.priceAmount),
    priceUnit: content.priceUnit,
    isNegotiable: content.isNegotiable,
    categoryId: content.categoryId,
    locationId: content.locationId,
    publicAddress: content.publicAddress,
    area: content.area,
    bedrooms: content.bedrooms,
    bathrooms: content.bathrooms,
    floors: content.floors,
    frontage: content.frontage,
    direction: content.direction,
    legalStatus: content.legalStatus,
    locationVisibility: content.locationVisibility,
    fullAddress: content.fullAddress,
    latitude: content.latitude,
    longitude: content.longitude,
    ownerName: content.ownerName,
    ownerPhone: content.ownerPhone,
    viewingNote: content.viewingNote,
    noteForStaff: content.noteForStaff,
  };
}

/** Lỗi vi phạm unique; `field` là tên cột/trường cần kiểm tra trong thông tin lỗi của Prisma. */
export function isUniqueViolation(error: unknown, field?: string): boolean {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== 'P2002'
  )
    return false;
  return (
    field === undefined || JSON.stringify(error.meta ?? {}).includes(field)
  );
}
