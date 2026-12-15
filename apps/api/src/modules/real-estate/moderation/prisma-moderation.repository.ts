import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import type { Page } from '../shared/listing-types.js';
import { toPage } from '../shared/listing-types.js';
import {
  isUniqueViolation,
  REVISION_MEDIA_INCLUDE,
  toChecklistJson,
  toDecisionRecord,
  toListingRecord,
  toRevisionRecord,
} from '../shared/prisma-mappers.js';
import {
  type DecisionResult,
  type DecisionWrite,
  ModerationRepository,
  type ModerationQueueItem,
  type ReviewRecord,
} from './moderation.repository.js';

/** Hoàn tác transaction khi revision đã được quyết định bởi request khác. */
class AlreadyDecidedError extends Error {}

@Injectable()
export class PrismaModerationRepository extends ModerationRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    super();
  }

  async listQueue(
    page: number,
    pageSize: number,
  ): Promise<Page<ModerationQueueItem>> {
    const where = { status: 'SUBMITTED' } as const;
    const [totalItems, revisions] = await Promise.all([
      this.prisma.listingRevision.count({ where }),
      this.prisma.listingRevision.findMany({
        where,
        orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          revisionNumber: true,
          title: true,
          submittedAt: true,
          listing: {
            select: {
              id: true,
              memberId: true,
              transactionType: true,
              currentApprovedRevisionId: true,
            },
          },
        },
      }),
    ]);
    const items = revisions.map((revision) => ({
      revisionId: revision.id,
      listingId: revision.listing.id,
      revisionNumber: revision.revisionNumber,
      title: revision.title ?? '',
      memberId: revision.listing.memberId,
      transactionType: revision.listing.transactionType,
      // Revision SUBMITTED luôn có submitted_at (check constraint).
      submittedAt: revision.submittedAt ?? new Date(0),
      isUpdateOfPublishedListing:
        revision.listing.currentApprovedRevisionId !== null,
    }));
    return toPage(items, totalItems, page, pageSize);
  }

  async findForReview(revisionId: string): Promise<ReviewRecord | null> {
    const revision = await this.prisma.listingRevision.findUnique({
      where: { id: revisionId },
      include: {
        ...REVISION_MEDIA_INCLUDE,
        listing: {
          include: {
            currentApprovedRevision: { include: REVISION_MEDIA_INCLUDE },
          },
        },
      },
    });
    if (!revision) return null;
    const decisions = await this.prisma.moderationDecision.findMany({
      where: { revision: { listingId: revision.listingId } },
      orderBy: { decidedAt: 'desc' },
      include: { revision: { select: { revisionNumber: true } } },
    });
    const { listing, ...revisionFields } = revision;
    return {
      listing: toListingRecord(listing),
      revision: toRevisionRecord(revisionFields),
      approvedRevision: listing.currentApprovedRevision
        ? toRevisionRecord(listing.currentApprovedRevision)
        : null,
      decisions: decisions.map(toDecisionRecord),
    };
  }

  async recordDecision(input: DecisionWrite): Promise<DecisionResult> {
    try {
      await this.prisma.$transaction(async (tx) => {
        // Chỉ một request chuyển được revision khỏi SUBMITTED; request còn lại nhận count = 0.
        const claimed = await tx.listingRevision.updateMany({
          where: {
            id: input.revisionId,
            listingId: input.listingId,
            status: 'SUBMITTED',
          },
          data: { status: input.plan.revisionStatus },
        });
        if (claimed.count !== 1) throw new AlreadyDecidedError();

        await tx.moderationDecision.create({
          data: {
            revisionId: input.revisionId,
            moderatorId: input.moderatorId,
            decision: input.decision,
            reasonCode: input.reasonCode,
            checklist: toChecklistJson(input.checklist),
            internalNote: input.internalNote,
            memberFeedback: input.memberFeedback,
            decidedAt: input.now,
          },
        });

        if (input.decision !== 'APPROVED') {
          await tx.listing.update({
            where: { id: input.listingId },
            data: {
              status: input.plan.listingStatus,
              ...(input.decision === 'REJECTED'
                ? { rejectedAt: input.now }
                : {}),
            },
          });
          return;
        }

        if (input.plan.supersededRevisionId) {
          await tx.listingRevision.updateMany({
            where: { id: input.plan.supersededRevisionId, status: 'APPROVED' },
            data: { status: 'SUPERSEDED' },
          });
        }
        const publication = input.publication;
        if (publication?.photoUrls || publication?.mapPin) {
          await tx.listingRevision.update({
            where: { id: input.revisionId },
            data: {
              ...(publication.photoUrls
                ? { photoUrls: publication.photoUrls }
                : {}),
              ...(publication.mapPin
                ? {
                    mapLatitude: publication.mapPin.lat,
                    mapLongitude: publication.mapPin.lng,
                  }
                : {}),
            },
          });
        }
        const listing = await tx.listing.update({
          where: { id: input.listingId },
          data: {
            status: input.plan.listingStatus,
            currentApprovedRevisionId: input.revisionId,
            publishedAt: input.publishedAt,
            ...(publication ? { expiresAt: publication.expiresAt } : {}),
            ...(input.slug ? { slug: input.slug } : {}),
          },
          select: { propertyId: true },
        });
        // Property phản ánh revision được duyệt gần nhất.
        const approved = await tx.listingRevision.findUniqueOrThrow({
          where: { id: input.revisionId },
        });
        await tx.property.update({
          where: { id: listing.propertyId },
          data: {
            categoryId: approved.categoryId,
            locationId: approved.locationId,
            publicAddress: approved.publicAddress,
            fullAddress: approved.fullAddress,
            latitude: approved.latitude,
            longitude: approved.longitude,
            area: approved.area,
            bedrooms: approved.bedrooms,
            bathrooms: approved.bathrooms,
            floors: approved.floors,
            frontage: approved.frontage,
            direction: approved.direction,
            legalStatus: approved.legalStatus,
          },
        });
      });
      return 'recorded';
    } catch (error) {
      if (
        error instanceof AlreadyDecidedError ||
        isUniqueViolation(error, 'revision_id') ||
        isUniqueViolation(error, 'revisionId')
      ) {
        return 'already-decided';
      }
      if (isUniqueViolation(error, 'slug')) return 'slug-taken';
      throw error;
    }
  }
}
