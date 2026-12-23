import { AuditTrail, Notifier } from '../../platform/index.js';
import { Inject, Injectable } from '@nestjs/common';
import {
  Clock,
  UserDirectory,
  type UserSummary,
} from '../../identity/index.js';
import { contentOf } from '../listings/listing-views.js';
import { buildListingSlug } from '../listings/listing-slug.js';
import { expiryFrom, planDecision } from '../listings/listing-state.js';
import { mapPinOffsetKey, publicMapPin } from '../listings/map-pin.js';
import { APP_CONFIG } from '../../../config/app-config.token.js';
import type { AppConfig } from '../../../config/env.js';
import {
  ListingMediaService,
  type MediaView,
  publicMediaPath,
} from '../media/listing-media.service.js';
import type {
  ChecklistEntry,
  DecisionType,
  ListingContent,
  ListingStatus,
  Page,
  ReasonCode,
  RevisionRecord,
  RevisionStatus,
  TransactionType,
} from '../shared/listing-types.js';
import { RealEstateError } from '../shared/real-estate-error.js';
import { assertChecklistComplete } from './checklist.js';
import {
  ModerationRepository,
  type ReviewRecord,
} from './moderation.repository.js';

export interface ApproveInput {
  checklist: ChecklistEntry[];
  internalNote?: string;
}

export interface RejectInput {
  checklist: ChecklistEntry[];
  reasonCode: ReasonCode;
  memberFeedback: string;
  internalNote?: string;
}

export interface DecisionResultView {
  revisionId: string;
  decision: DecisionType;
  listingStatus: ListingStatus;
}

export interface QueueItemView {
  revisionId: string;
  listingId: string;
  revisionNumber: number;
  title: string;
  transactionType: TransactionType;
  submittedAt: string;
  isUpdateOfPublishedListing: boolean;
  member: { id: string; displayName: string | null };
}

interface RevisionView {
  id: string;
  revisionNumber: number;
  status: RevisionStatus;
  submittedAt: string | null;
  content: ListingContent;
}

export interface ReviewView {
  listing: {
    id: string;
    status: ListingStatus;
    transactionType: TransactionType;
    slug: string | null;
    publishedAt: string | null;
  };
  member: UserSummary | null;
  revision: RevisionView;
  /** Kho ảnh của tin (URL ký, hết hạn sau ít phút); revision.content.mediaIds cho biết thứ tự. */
  media: MediaView[];
  /** Phiên bản đang công khai (để so sánh), nếu có. */
  publishedRevision: RevisionView | null;
  /** Lịch sử quyết định của listing, gồm ghi chú nội bộ (chỉ nhân viên thấy). */
  history: {
    revisionNumber: number;
    decision: DecisionType;
    reasonCode: ReasonCode | null;
    memberFeedback: string | null;
    internalNote: string | null;
    checklist: ChecklistEntry[];
    moderator: { id: string; displayName: string | null };
    decidedAt: string;
  }[];
}

/** Số lần thử lại khi slug sinh ra bị trùng (rất hiếm vì có hậu tố ngẫu nhiên). */
const SLUG_ATTEMPTS = 3;

function toRevisionView(revision: RevisionRecord): RevisionView {
  return {
    id: revision.id,
    revisionNumber: revision.revisionNumber,
    status: revision.status,
    submittedAt: revision.submittedAt?.toISOString() ?? null,
    content: contentOf(revision),
  };
}

/** Kiểm duyệt: hàng chờ, xem chi tiết, duyệt / từ chối / yêu cầu chỉnh sửa. */
@Injectable()
export class ModerationService {
  constructor(
    @Inject(ModerationRepository)
    private readonly moderation: ModerationRepository,
    @Inject(UserDirectory) private readonly users: UserDirectory,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(ListingMediaService) private readonly media: ListingMediaService,
    @Inject(APP_CONFIG) config: AppConfig,
    @Inject(Notifier) private readonly notifier: Notifier,
    @Inject(AuditTrail) private readonly audit: AuditTrail,
  ) {
    this.mapPinKey = mapPinOffsetKey(config.auth.jwt.secret);
  }

  private readonly mapPinKey: Buffer;

  async queue(page: number, pageSize: number): Promise<Page<QueueItemView>> {
    const result = await this.moderation.listQueue(page, pageSize);
    const members = await this.users.getSummaries(
      result.items.map((item) => item.memberId),
    );
    return {
      ...result,
      items: result.items.map(({ memberId, submittedAt, ...item }) => ({
        ...item,
        submittedAt: submittedAt.toISOString(),
        member: {
          id: memberId,
          displayName: members.get(memberId)?.displayName ?? null,
        },
      })),
    };
  }

  async review(revisionId: string): Promise<ReviewView> {
    const record = await this.findReview(revisionId);
    const people = await this.users.getSummaries([
      record.listing.memberId,
      ...record.decisions.map((decision) => decision.moderatorId),
    ]);
    const { listing } = record;
    return {
      listing: {
        id: listing.id,
        status: listing.status,
        transactionType: listing.transactionType,
        slug: listing.slug,
        publishedAt: listing.publishedAt?.toISOString() ?? null,
      },
      member: people.get(listing.memberId) ?? null,
      revision: toRevisionView(record.revision),
      media: await this.media.viewsFor(listing.id),
      publishedRevision: record.approvedRevision
        ? toRevisionView(record.approvedRevision)
        : null,
      history: record.decisions.map((decision) => ({
        revisionNumber: decision.revisionNumber,
        decision: decision.decision,
        reasonCode: decision.reasonCode,
        memberFeedback: decision.memberFeedback,
        internalNote: decision.internalNote,
        checklist: decision.checklist,
        moderator: {
          id: decision.moderatorId,
          displayName: people.get(decision.moderatorId)?.displayName ?? null,
        },
        decidedAt: decision.decidedAt.toISOString(),
      })),
    };
  }

  approve(
    moderatorId: string,
    revisionId: string,
    input: ApproveInput,
  ): Promise<DecisionResultView> {
    return this.decide(moderatorId, revisionId, 'APPROVED', {
      checklist: input.checklist,
      reasonCode: null,
      memberFeedback: null,
      internalNote: input.internalNote ?? null,
    });
  }

  reject(
    moderatorId: string,
    revisionId: string,
    input: RejectInput,
  ): Promise<DecisionResultView> {
    return this.decide(
      moderatorId,
      revisionId,
      'REJECTED',
      this.feedbackFields(input),
    );
  }

  requestChanges(
    moderatorId: string,
    revisionId: string,
    input: RejectInput,
  ): Promise<DecisionResultView> {
    return this.decide(
      moderatorId,
      revisionId,
      'CHANGES_REQUESTED',
      this.feedbackFields(input),
    );
  }

  private feedbackFields(input: RejectInput) {
    return {
      checklist: input.checklist,
      reasonCode: input.reasonCode,
      memberFeedback: input.memberFeedback,
      internalNote: input.internalNote ?? null,
    };
  }

  private async findReview(revisionId: string): Promise<ReviewRecord> {
    const record = await this.moderation.findForReview(revisionId);
    if (!record) throw new RealEstateError('REVISION_NOT_FOUND');
    return record;
  }

  /** Báo kết quả cho thành viên (trong ứng dụng) và ghi nhật ký kiểm toán. Lỗi ở đây không hủy quyết định đã lưu. */
  private async afterDecision(
    moderatorId: string,
    listingId: string,
    memberId: string,
    title: string | null,
    revisionId: string,
    decision: DecisionType,
    reasonCode: ReasonCode | null,
  ): Promise<void> {
    const name = title ? `"${title.slice(0, 80)}"` : 'của bạn';
    const message =
      decision === 'APPROVED'
        ? { type: 'LISTING_APPROVED', title: `Tin ${name} đã được duyệt và hiển thị trên website` }
        : decision === 'REJECTED'
          ? { type: 'LISTING_REJECTED', title: `Tin ${name} không được duyệt`, body: 'Xem lý do trong mục Tin đăng của tôi.' }
          : { type: 'LISTING_CHANGES_REQUESTED', title: `Tin ${name} cần chỉnh sửa trước khi duyệt`, body: 'Xem góp ý của nhân viên kiểm duyệt và gửi lại.' };
    await this.notifier.notify([memberId], { ...message, link: '/tai-khoan/tin-dang', senderId: null });
    await this.audit.record({
      actorId: moderatorId,
      action: `LISTING_${decision}`,
      targetType: 'LISTING',
      targetId: listingId,
      metadata: { revisionId, reasonCode },
    });
  }

  private async decide(
    moderatorId: string,
    revisionId: string,
    decision: DecisionType,
    fields: Pick<ApproveInput, 'checklist'> & {
      reasonCode: ReasonCode | null;
      memberFeedback: string | null;
      internalNote: string | null;
    },
  ): Promise<DecisionResultView> {
    const { listing, revision } = await this.findReview(revisionId);
    if (listing.memberId === moderatorId)
      throw new RealEstateError('MODERATION_SELF_REVIEW');
    const plan = planDecision(listing, revision, decision);
    if (decision === 'APPROVED') assertChecklistComplete(fields.checklist);

    const now = this.clock.now();
    for (let attempt = 0; attempt < SLUG_ATTEMPTS; attempt += 1) {
      const result = await this.moderation.recordDecision({
        listingId: listing.id,
        revisionId,
        moderatorId,
        decision,
        ...fields,
        plan,
        slug:
          decision === 'APPROVED' && !listing.slug
            ? buildListingSlug(revision.title ?? '')
            : null,
        publishedAt:
          decision === 'APPROVED' ? (listing.publishedAt ?? now) : null,
        publication:
          decision === 'APPROVED'
            ? {
                photoUrls:
                  revision.mediaIds.length > 0
                    ? revision.mediaIds.map(publicMediaPath)
                    : null,
                mapPin: publicMapPin(
                  this.mapPinKey,
                  listing.id,
                  revision.latitude,
                  revision.longitude,
                  revision.locationVisibility,
                ),
                expiresAt: expiryFrom(now),
              }
            : null,
        now,
      });
      if (result === 'recorded') {
        await this.afterDecision(moderatorId, listing.id, listing.memberId, revision.title, revisionId, decision, fields.reasonCode);
        return { revisionId, decision, listingStatus: plan.listingStatus };
      }
      if (result === 'already-decided')
        throw new RealEstateError('MODERATION_ALREADY_DECIDED');
    }
    throw new RealEstateError('REVISION_CONFLICT');
  }
}
