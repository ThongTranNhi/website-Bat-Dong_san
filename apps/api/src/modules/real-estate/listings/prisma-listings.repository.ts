import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import type {
  DecisionRecord,
  ListingAggregate,
  ListingContent,
  ListingStatus,
  MemberListingStatus,
  Page,
} from '../shared/listing-types.js';
import { toPage } from '../shared/listing-types.js';
import {
  isUniqueViolation,
  REVISION_MEDIA_INCLUDE,
  toDecisionRecord,
  toListingRecord,
  toRevisionContentData,
  toRevisionRecord,
} from '../shared/prisma-mappers.js';
import {
  ListingsRepository,
  type MemberListingFilter,
  type NewListing,
  type NewRevision,
} from './listings.repository.js';

const AGGREGATE_INCLUDE = {
  revisions: {
    orderBy: { revisionNumber: 'desc' },
    take: 1,
    include: REVISION_MEDIA_INCLUDE,
  },
  currentApprovedRevision: { include: REVISION_MEDIA_INCLUDE },
} satisfies Prisma.ListingInclude;

function mediaRows(mediaIds: readonly string[]) {
  return mediaIds.map((mediaId, position) => ({ mediaId, position }));
}

type ListingWithRevisions = Prisma.ListingGetPayload<{
  include: typeof AGGREGATE_INCLUDE;
}>;

/** EXPIRED là trạng thái suy ra: tin đã duyệt có expiresAt ≤ now. PUBLISHED/HIDDEN chỉ gồm tin chưa hết hạn. */
function statusWhere(
  status: MemberListingStatus | undefined,
  now: Date,
): Prisma.ListingWhereInput {
  if (!status) return {};
  if (status === 'EXPIRED')
    return { status: { in: ['PUBLISHED', 'HIDDEN'] }, expiresAt: { lte: now } };
  if (status === 'PUBLISHED' || status === 'HIDDEN')
    return {
      status,
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    };
  return { status };
}

/** Dùng để hoàn tác transaction khi điều kiện chuyển trạng thái không còn đúng. */
class StaleStateError extends Error {}

@Injectable()
export class PrismaListingsRepository extends ListingsRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    super();
  }

  async create(input: NewListing): Promise<ListingAggregate> {
    const listingId = await this.prisma.$transaction(async (tx) => {
      const property = await tx.property.create({
        data: {
          ownerId: input.memberId,
          categoryId: input.content.categoryId,
          locationId: input.content.locationId,
        },
      });
      const listing = await tx.listing.create({
        data: {
          propertyId: property.id,
          memberId: input.memberId,
          transactionType: input.transactionType,
        },
      });
      await tx.listingRevision.create({
        data: {
          listingId: listing.id,
          revisionNumber: 1,
          createdById: input.memberId,
          ...toRevisionContentData(input.content),
          media: { create: mediaRows(input.content.mediaIds) },
        },
      });
      return listing.id;
    });
    const aggregate = await this.findForMember(listingId, input.memberId);
    if (!aggregate) throw new Error('Created listing could not be loaded');
    return aggregate;
  }

  async findForMember(
    listingId: string,
    memberId: string,
  ): Promise<ListingAggregate | null> {
    const listing = await this.prisma.listing.findFirst({
      where: { id: listingId, memberId },
      include: AGGREGATE_INCLUDE,
    });
    if (!listing) return null;
    const decisions = await this.latestDecisions([listing.id]);
    return this.toAggregate(listing, decisions.get(listing.id) ?? null);
  }

  async listForMember(
    memberId: string,
    filter: MemberListingFilter,
  ): Promise<Page<ListingAggregate>> {
    const where = {
      memberId,
      ...statusWhere(filter.status, filter.now),
    } satisfies Prisma.ListingWhereInput;
    const [totalItems, listings] = await Promise.all([
      this.prisma.listing.count({ where }),
      this.prisma.listing.findMany({
        where,
        include: AGGREGATE_INCLUDE,
        orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
      }),
    ]);
    const decisions = await this.latestDecisions(
      listings.map((listing) => listing.id),
    );
    const items = listings.map((listing) =>
      this.toAggregate(listing, decisions.get(listing.id) ?? null),
    );
    return toPage(items, totalItems, filter.page, filter.pageSize);
  }

  async updateDraft(
    revisionId: string,
    content: ListingContent,
    _now: Date,
  ): Promise<boolean> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const result = await tx.listingRevision.updateMany({
          where: { id: revisionId, status: 'DRAFT' },
          data: toRevisionContentData(content),
        });
        if (result.count !== 1) throw new StaleStateError();
        await tx.listingRevisionMedia.deleteMany({ where: { revisionId } });
        await tx.listingRevisionMedia.createMany({
          data: mediaRows(content.mediaIds).map((row) => ({
            ...row,
            revisionId,
          })),
        });
      });
      return true;
    } catch (error) {
      if (error instanceof StaleStateError) return false;
      throw error;
    }
  }

  async createRevision(input: NewRevision): Promise<boolean> {
    try {
      await this.prisma.listingRevision.create({
        data: {
          listingId: input.listingId,
          revisionNumber: input.revisionNumber,
          createdById: input.createdById,
          ...toRevisionContentData(input.content),
          media: { create: mediaRows(input.content.mediaIds) },
        },
      });
      return true;
    } catch (error) {
      // Trùng (listing_id, revision_number): request khác vừa tạo revision mới.
      if (isUniqueViolation(error)) return false;
      throw error;
    }
  }

  async submit(input: {
    listingId: string;
    revisionId: string;
    listingStatus: ListingStatus;
    now: Date;
  }): Promise<boolean> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const revision = await tx.listingRevision.updateMany({
          where: {
            id: input.revisionId,
            listingId: input.listingId,
            status: 'DRAFT',
          },
          data: { status: 'SUBMITTED', submittedAt: input.now },
        });
        const listing = await tx.listing.updateMany({
          where: { id: input.listingId, status: { not: 'ARCHIVED' } },
          data: { status: input.listingStatus, submittedAt: input.now },
        });
        if (revision.count !== 1 || listing.count !== 1)
          throw new StaleStateError();
      });
      return true;
    } catch (error) {
      if (error instanceof StaleStateError) return false;
      throw error;
    }
  }

  async archive(listingId: string, now: Date): Promise<boolean> {
    const result = await this.prisma.listing.updateMany({
      where: {
        id: listingId,
        status: { not: 'ARCHIVED' },
        revisions: { none: { status: 'SUBMITTED' } },
      },
      data: { status: 'ARCHIVED', archivedAt: now },
    });
    return result.count === 1;
  }

  async setVisibility(
    listingId: string,
    from: 'PUBLISHED' | 'HIDDEN',
    to: 'PUBLISHED' | 'HIDDEN',
    _now: Date,
  ): Promise<boolean> {
    const result = await this.prisma.listing.updateMany({
      where: {
        id: listingId,
        status: from,
        currentApprovedRevisionId: { not: null },
      },
      data: { status: to },
    });
    return result.count === 1;
  }

  async renew(listingId: string, expiresAt: Date, _now: Date): Promise<boolean> {
    const result = await this.prisma.listing.updateMany({
      where: {
        id: listingId,
        status: { in: ['PUBLISHED', 'HIDDEN'] },
        currentApprovedRevisionId: { not: null },
      },
      data: { expiresAt },
    });
    return result.count === 1;
  }

  /** Quyết định kiểm duyệt gần nhất của mỗi listing (có thể thuộc revision trước revision mới nhất). */
  private async latestDecisions(
    listingIds: string[],
  ): Promise<Map<string, DecisionRecord>> {
    if (listingIds.length === 0) return new Map();
    const decisions = await this.prisma.moderationDecision.findMany({
      where: { revision: { listingId: { in: listingIds } } },
      orderBy: { decidedAt: 'desc' },
      include: {
        revision: { select: { listingId: true, revisionNumber: true } },
      },
    });
    const latest = new Map<string, DecisionRecord>();
    for (const decision of decisions) {
      if (!latest.has(decision.revision.listingId))
        latest.set(decision.revision.listingId, toDecisionRecord(decision));
    }
    return latest;
  }

  private toAggregate(
    listing: ListingWithRevisions,
    latestDecision: DecisionRecord | null,
  ): ListingAggregate {
    const [latestRevision] = listing.revisions;
    if (!latestRevision) throw new Error('Listing has no revision');
    return {
      listing: toListingRecord(listing),
      latestRevision: toRevisionRecord(latestRevision),
      approvedRevision: listing.currentApprovedRevision
        ? toRevisionRecord(listing.currentApprovedRevision)
        : null,
      latestDecision,
    };
  }
}
