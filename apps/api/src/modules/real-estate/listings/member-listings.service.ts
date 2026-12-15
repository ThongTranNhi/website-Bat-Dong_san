import { Inject, Injectable } from '@nestjs/common';
import { Clock } from '../../identity/index.js';
import { CategoriesRepository } from '../categories/categories.repository.js';
import { LocationsRepository } from '../locations/locations.repository.js';
import type {
  ListingAggregate,
  ListingContent,
  MemberListingStatus,
  Page,
  TransactionType,
} from '../shared/listing-types.js';
import { RealEstateError } from '../shared/real-estate-error.js';
import {
  applyContentPatch,
  emptyContent,
  findMissingFields,
  type ListingContentPatch,
} from './listing-content.js';
import { ListingMediaService } from '../media/listing-media.service.js';
import {
  canArchive,
  canHide,
  canRenew,
  canUnhide,
  expiryFrom,
  planEdit,
  planSubmit,
} from './listing-state.js';
import {
  contentOf,
  type MemberListingDetail,
  type MemberListingSummary,
  toMemberDetail,
  toMemberSummary,
} from './listing-views.js';
import { ListingsRepository } from './listings.repository.js';

export type CreateListingInput = ListingContentPatch & {
  transactionType: TransactionType;
  categoryId: string;
  locationId: string;
};

export interface MemberListingQuery {
  status?: MemberListingStatus;
  page: number;
  pageSize: number;
}

/**
 * Use case của thành viên: tạo, sửa, gửi duyệt, lưu trữ tin của chính mình.
 * memberId luôn lấy từ người dùng đã xác thực; tin của người khác được báo "không tìm thấy".
 */
@Injectable()
export class MemberListingsService {
  constructor(
    @Inject(ListingsRepository) private readonly listings: ListingsRepository,
    @Inject(CategoriesRepository)
    private readonly categories: CategoriesRepository,
    @Inject(LocationsRepository)
    private readonly locations: LocationsRepository,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(ListingMediaService) private readonly media: ListingMediaService,
  ) {}

  async create(
    memberId: string,
    input: CreateListingInput,
  ): Promise<MemberListingDetail> {
    const { transactionType, ...patch } = input;
    // Kho ảnh của tin mới còn trống: ảnh chỉ gắn được sau khi tải lên.
    if (patch.mediaIds && patch.mediaIds.length > 0)
      throw new RealEstateError('MEDIA_NOT_IN_LISTING');
    const content = applyContentPatch(emptyContent(input), patch);
    await this.assertReferences(content, transactionType);
    const aggregate = await this.listings.create({
      memberId,
      transactionType,
      content,
      now: this.clock.now(),
    });
    return toMemberDetail(aggregate, this.clock.now());
  }

  async list(
    memberId: string,
    query: MemberListingQuery,
  ): Promise<Page<MemberListingSummary>> {
    const now = this.clock.now();
    const page = await this.listings.listForMember(memberId, {
      ...query,
      now,
    });
    const items = await Promise.all(
      page.items.map(async (aggregate) => {
        const [coverId] = aggregate.latestRevision.mediaIds;
        const coverUrl = coverId
          ? await this.media.thumbUrl(aggregate.listing.id, coverId)
          : null;
        return toMemberSummary(aggregate, now, coverUrl);
      }),
    );
    return { ...page, items };
  }

  async get(memberId: string, listingId: string): Promise<MemberListingDetail> {
    const aggregate = await this.findOwned(memberId, listingId);
    return toMemberDetail(
      aggregate,
      this.clock.now(),
      await this.media.viewsFor(listingId),
    );
  }

  async update(
    memberId: string,
    listingId: string,
    patch: ListingContentPatch,
  ): Promise<MemberListingDetail> {
    const { listing, latestRevision } = await this.findOwned(
      memberId,
      listingId,
    );
    const plan = planEdit(listing, latestRevision);
    const content = applyContentPatch(contentOf(latestRevision), patch);
    if (patch.categoryId !== undefined || patch.locationId !== undefined) {
      await this.assertReferences(content, listing.transactionType);
    }
    if (patch.mediaIds !== undefined) {
      const owned = await this.media.idsOf(listingId);
      if (!patch.mediaIds.every((id) => owned.has(id)))
        throw new RealEstateError('MEDIA_NOT_IN_LISTING');
    }

    const now = this.clock.now();
    const saved =
      plan.kind === 'update-draft'
        ? await this.listings.updateDraft(plan.revisionId, content, now)
        : await this.listings.createRevision({
            listingId,
            revisionNumber: plan.revisionNumber,
            createdById: memberId,
            content,
            now,
          });
    if (!saved) throw new RealEstateError('REVISION_CONFLICT');
    return this.get(memberId, listingId);
  }

  async submit(
    memberId: string,
    listingId: string,
  ): Promise<MemberListingDetail> {
    const { listing, latestRevision } = await this.findOwned(
      memberId,
      listingId,
    );
    const { listingStatus } = planSubmit(listing, latestRevision);

    const missing = findMissingFields(latestRevision);
    if (missing.length > 0)
      throw new RealEstateError('LISTING_INCOMPLETE', missing);
    await this.assertReferences(latestRevision, listing.transactionType);

    const submitted = await this.listings.submit({
      listingId,
      revisionId: latestRevision.id,
      listingStatus,
      now: this.clock.now(),
    });
    if (!submitted) throw new RealEstateError('LISTING_INVALID_STATE');
    return this.get(memberId, listingId);
  }

  async archive(
    memberId: string,
    listingId: string,
  ): Promise<MemberListingDetail> {
    const { listing, latestRevision } = await this.findOwned(
      memberId,
      listingId,
    );
    if (
      !canArchive(listing, latestRevision) ||
      !(await this.listings.archive(listingId, this.clock.now()))
    ) {
      throw new RealEstateError('LISTING_INVALID_STATE');
    }
    return this.get(memberId, listingId);
  }

  /** Tạm ẩn tin đang công khai; hiện lại không cần duyệt lại. */
  async hide(memberId: string, listingId: string): Promise<MemberListingDetail> {
    const { listing } = await this.findOwned(memberId, listingId);
    if (
      !canHide(listing) ||
      !(await this.listings.setVisibility(
        listingId,
        'PUBLISHED',
        'HIDDEN',
        this.clock.now(),
      ))
    )
      throw new RealEstateError('LISTING_INVALID_STATE');
    return this.get(memberId, listingId);
  }

  async unhide(
    memberId: string,
    listingId: string,
  ): Promise<MemberListingDetail> {
    const { listing } = await this.findOwned(memberId, listingId);
    if (
      !canUnhide(listing) ||
      !(await this.listings.setVisibility(
        listingId,
        'HIDDEN',
        'PUBLISHED',
        this.clock.now(),
      ))
    )
      throw new RealEstateError('LISTING_INVALID_STATE');
    return this.get(memberId, listingId);
  }

  /** Gia hạn thêm 30 ngày kể từ hôm nay, khi tin đã hết hạn hoặc sắp hết hạn. */
  async renew(memberId: string, listingId: string): Promise<MemberListingDetail> {
    const { listing } = await this.findOwned(memberId, listingId);
    const now = this.clock.now();
    if (!canRenew(listing, now)) throw new RealEstateError('RENEW_NOT_ALLOWED');
    if (!(await this.listings.renew(listingId, expiryFrom(now), now)))
      throw new RealEstateError('LISTING_INVALID_STATE');
    return this.get(memberId, listingId);
  }

  private async findOwned(
    memberId: string,
    listingId: string,
  ): Promise<ListingAggregate> {
    const aggregate = await this.listings.findForMember(listingId, memberId);
    if (!aggregate) throw new RealEstateError('LISTING_NOT_FOUND');
    return aggregate;
  }

  /** Category và location phải tồn tại, đang hoạt động; category phải cho phép loại giao dịch. */
  private async assertReferences(
    content: Pick<ListingContent, 'categoryId' | 'locationId'>,
    transactionType: TransactionType,
  ) {
    const category = await this.categories.findById(content.categoryId);
    if (!category?.isActive)
      throw new RealEstateError('CATEGORY_NOT_AVAILABLE');
    if (!category.allowedTransactionTypes.includes(transactionType)) {
      throw new RealEstateError('TRANSACTION_TYPE_NOT_ALLOWED');
    }
    const location = await this.locations.findById(content.locationId);
    if (!location?.isActive)
      throw new RealEstateError('LOCATION_NOT_AVAILABLE');
  }
}
