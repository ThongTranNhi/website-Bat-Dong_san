import { randomUUID } from 'node:crypto';
import {
  type AdminListingFilter,
  type AdminListingItem,
  AdminListingsQuery,
} from '../../src/modules/real-estate/listings/admin-listings.query.js';
import {
  type CategoryRecord,
  CategoriesRepository,
} from '../../src/modules/real-estate/categories/categories.repository.js';
import {
  ListingsRepository,
  type MemberListingFilter,
  type NewListing,
  type NewRevision,
} from '../../src/modules/real-estate/listings/listings.repository.js';
import {
  type PublicListingFilter,
  type PublicListingRecord,
  PublicListingsQuery,
} from '../../src/modules/real-estate/listings/public-listings.query.js';
import {
  type LocationFilter,
  type LocationRecord,
  LocationsRepository,
} from '../../src/modules/real-estate/locations/locations.repository.js';
import {
  type DecisionResult,
  type DecisionWrite,
  ModerationRepository,
  type ModerationQueueItem,
  type ReviewRecord,
} from '../../src/modules/real-estate/moderation/moderation.repository.js';
import {
  type GeocodeResult,
  Geocoder,
} from '../../src/modules/real-estate/geocoding/geocoder.js';
import { isExpired } from '../../src/modules/real-estate/listings/listing-state.js';
import type { MapPin } from '../../src/modules/real-estate/listings/map-pin.js';
import {
  MediaRepository,
  type NewMedia,
} from '../../src/modules/real-estate/media/media.repository.js';
import { MediaStorage } from '../../src/modules/real-estate/media/media-storage.js';
import {
  type DecisionRecord,
  type ListingAggregate,
  type ListingContent,
  type ListingRecord,
  type ListingStatus,
  type MediaRecord,
  type MemberListingStatus,
  type Page,
  type RevisionRecord,
  toPage,
} from '../../src/modules/real-estate/shared/listing-types.js';

// Test double in-memory cho các port Real Estate. Mô phỏng các ràng buộc mà bản Prisma phải đảm bảo:
// unique (listing, revision_number), unique decision theo revision, unique slug và cập nhật có điều kiện.
// Mỗi thao tác ghi kiểm tra và đổi trạng thái đồng bộ (không await ở giữa) nên tương đương nguyên tử.

const copy = <T>(value: T): T => structuredClone(value);

export class InMemoryRealEstateStore {
  constructor(readonly now: () => Date = () => new Date()) {}

  readonly media = new Map<string, MediaRecord>();
  /** Dữ liệu công khai ghi khi duyệt (photo_urls, map_latitude/longitude của revision). */
  readonly publications = new Map<
    string,
    { photoUrls: string[] | null; mapPin: MapPin | null }
  >();
  readonly categories = new Map<string, CategoryRecord>();
  readonly locations = new Map<string, LocationRecord>();
  readonly listings = new Map<string, ListingRecord>();
  readonly revisions = new Map<string, RevisionRecord>();
  readonly decisions = new Map<string, DecisionRecord>();
  readonly properties = new Map<
    string,
    { id: string; ownerId: string; syncedFromRevisionId: string | null }
  >();

  seedCategory(
    input: Partial<CategoryRecord> & { slug: string },
  ): CategoryRecord {
    const category: CategoryRecord = {
      id: randomUUID(),
      name: input.slug,
      allowedTransactionTypes: ['SALE', 'RENT'],
      group: 'SALE',
      description: null,
      sortOrder: this.categories.size,
      isActive: true,
      ...input,
    };
    this.categories.set(category.id, category);
    return category;
  }

  seedLocation(
    input: Partial<LocationRecord> & {
      slug: string;
      level: LocationRecord['level'];
    },
  ): LocationRecord {
    const location: LocationRecord = {
      id: randomUUID(),
      code: `${input.slug}-${this.locations.size}`,
      name: input.slug,
      parentId: null,
      isActive: true,
      ...input,
    };
    this.locations.set(location.id, location);
    return location;
  }

  revisionsOf(listingId: string): RevisionRecord[] {
    return [...this.revisions.values()]
      .filter((revision) => revision.listingId === listingId)
      .sort((a, b) => a.revisionNumber - b.revisionNumber);
  }

  aggregate(listing: ListingRecord): ListingAggregate {
    const revisions = this.revisionsOf(listing.id);
    const decisions = this.decisionsOf(listing.id);
    return copy({
      listing,
      latestRevision: revisions[revisions.length - 1],
      approvedRevision: listing.currentApprovedRevisionId
        ? (this.revisions.get(listing.currentApprovedRevisionId) ?? null)
        : null,
      latestDecision: decisions[0] ?? null,
    });
  }

  decisionsOf(listingId: string): DecisionRecord[] {
    const revisionIds = new Set(
      this.revisionsOf(listingId).map((revision) => revision.id),
    );
    return [...this.decisions.values()]
      .filter((decision) => revisionIds.has(decision.revisionId))
      .sort(
        (a, b) =>
          b.decidedAt.getTime() - a.decidedAt.getTime() ||
          b.revisionNumber - a.revisionNumber,
      );
  }

  insertRevision(input: NewRevision): RevisionRecord {
    const revision: RevisionRecord = {
      ...input.content,
      id: randomUUID(),
      listingId: input.listingId,
      revisionNumber: input.revisionNumber,
      status: 'DRAFT',
      createdById: input.createdById,
      submittedAt: null,
      createdAt: input.now,
      updatedAt: input.now,
    };
    this.revisions.set(revision.id, revision);
    return revision;
  }

  /** Chuỗi địa giới từ cấp cao nhất xuống location đã cho. */
  locationChain(locationId: string): LocationRecord[] {
    const chain: LocationRecord[] = [];
    let current = this.locations.get(locationId);
    while (current) {
      chain.unshift(current);
      current = current.parentId
        ? this.locations.get(current.parentId)
        : undefined;
    }
    return chain;
  }
}

export class InMemoryCategoriesRepository extends CategoriesRepository {
  constructor(private readonly store: InMemoryRealEstateStore) {
    super();
  }

  async listActive(): Promise<CategoryRecord[]> {
    return [...this.store.categories.values()]
      .filter((category) => category.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(copy);
  }

  async findById(id: string): Promise<CategoryRecord | null> {
    const category = this.store.categories.get(id);
    return category ? copy(category) : null;
  }
}

export class InMemoryLocationsRepository extends LocationsRepository {
  constructor(private readonly store: InMemoryRealEstateStore) {
    super();
  }

  async listActive(filter: LocationFilter): Promise<LocationRecord[]> {
    return [...this.store.locations.values()]
      .filter(
        (location) =>
          location.isActive &&
          (filter.level === undefined || location.level === filter.level) &&
          (filter.parentId === undefined ||
            location.parentId === filter.parentId),
      )
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(copy);
  }

  async findById(id: string): Promise<LocationRecord | null> {
    const location = this.store.locations.get(id);
    return location ? copy(location) : null;
  }
}

export class InMemoryListingsRepository extends ListingsRepository {
  constructor(private readonly store: InMemoryRealEstateStore) {
    super();
  }

  async create(input: NewListing): Promise<ListingAggregate> {
    const propertyId = randomUUID();
    this.store.properties.set(propertyId, {
      id: propertyId,
      ownerId: input.memberId,
      syncedFromRevisionId: null,
    });
    const listing: ListingRecord = {
      id: randomUUID(),
      propertyId,
      memberId: input.memberId,
      transactionType: input.transactionType,
      status: 'DRAFT',
      slug: null,
      currentApprovedRevisionId: null,
      submittedAt: null,
      publishedAt: null,
      rejectedAt: null,
      archivedAt: null,
      expiresAt: null,
      createdAt: input.now,
      updatedAt: input.now,
    };
    this.store.listings.set(listing.id, listing);
    this.store.insertRevision({
      listingId: listing.id,
      revisionNumber: 1,
      createdById: input.memberId,
      content: input.content,
      now: input.now,
    });
    return this.store.aggregate(listing);
  }

  async findForMember(
    listingId: string,
    memberId: string,
  ): Promise<ListingAggregate | null> {
    const listing = this.store.listings.get(listingId);
    return listing && listing.memberId === memberId
      ? this.store.aggregate(listing)
      : null;
  }

  async listForMember(
    memberId: string,
    filter: MemberListingFilter,
  ): Promise<Page<ListingAggregate>> {
    const matching = [...this.store.listings.values()]
      .filter(
        (listing) =>
          listing.memberId === memberId &&
          matchesStatus(listing, filter.status, filter.now),
      )
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
    const start = (filter.page - 1) * filter.pageSize;
    const items = matching
      .slice(start, start + filter.pageSize)
      .map((listing) => this.store.aggregate(listing));
    return toPage(items, matching.length, filter.page, filter.pageSize);
  }

  async updateDraft(
    revisionId: string,
    content: ListingContent,
    now: Date,
  ): Promise<boolean> {
    const revision = this.store.revisions.get(revisionId);
    if (!revision || revision.status !== 'DRAFT') return false;
    Object.assign(revision, content, { updatedAt: now });
    return true;
  }

  async createRevision(input: NewRevision): Promise<boolean> {
    const exists = this.store
      .revisionsOf(input.listingId)
      .some((revision) => revision.revisionNumber === input.revisionNumber);
    if (exists) return false;
    this.store.insertRevision(input);
    return true;
  }

  async submit(input: {
    listingId: string;
    revisionId: string;
    listingStatus: ListingStatus;
    now: Date;
  }): Promise<boolean> {
    const revision = this.store.revisions.get(input.revisionId);
    const listing = this.store.listings.get(input.listingId);
    if (
      !revision ||
      !listing ||
      revision.status !== 'DRAFT' ||
      listing.status === 'ARCHIVED'
    )
      return false;
    Object.assign(revision, {
      status: 'SUBMITTED',
      submittedAt: input.now,
      updatedAt: input.now,
    });
    Object.assign(listing, {
      status: input.listingStatus,
      submittedAt: input.now,
      updatedAt: input.now,
    });
    return true;
  }

  async setVisibility(
    listingId: string,
    from: 'PUBLISHED' | 'HIDDEN',
    to: 'PUBLISHED' | 'HIDDEN',
    now: Date,
  ): Promise<boolean> {
    const listing = this.store.listings.get(listingId);
    if (!listing || listing.status !== from || !listing.currentApprovedRevisionId)
      return false;
    Object.assign(listing, { status: to, updatedAt: now });
    return true;
  }

  async renew(listingId: string, expiresAt: Date, now: Date): Promise<boolean> {
    const listing = this.store.listings.get(listingId);
    if (
      !listing ||
      (listing.status !== 'PUBLISHED' && listing.status !== 'HIDDEN') ||
      !listing.currentApprovedRevisionId
    )
      return false;
    Object.assign(listing, { expiresAt, updatedAt: now });
    return true;
  }

  async archive(listingId: string, now: Date): Promise<boolean> {
    const listing = this.store.listings.get(listingId);
    const pending = this.store
      .revisionsOf(listingId)
      .some((revision) => revision.status === 'SUBMITTED');
    if (!listing || listing.status === 'ARCHIVED' || pending) return false;
    Object.assign(listing, {
      status: 'ARCHIVED',
      archivedAt: now,
      updatedAt: now,
    });
    return true;
  }
}

export class InMemoryPublicListingsQuery extends PublicListingsQuery {
  constructor(private readonly store: InMemoryRealEstateStore) {
    super();
  }

  private toRecord(listing: ListingRecord): PublicListingRecord | null {
    if (
      listing.status !== 'PUBLISHED' ||
      isExpired(listing, this.store.now()) ||
      !listing.currentApprovedRevisionId ||
      !listing.slug ||
      !listing.publishedAt
    ) {
      return null;
    }
    const publication = this.store.publications.get(
      listing.currentApprovedRevisionId,
    );
    const revision = this.store.revisions.get(
      listing.currentApprovedRevisionId,
    );
    const category = revision
      ? this.store.categories.get(revision.categoryId)
      : undefined;
    if (!revision || !category) return null;
    return copy({
      slug: listing.slug,
      transactionType: listing.transactionType,
      publishedAt: listing.publishedAt,
      title: revision.title ?? '',
      description: revision.description ?? '',
      priceAmount: revision.priceAmount,
      priceUnit: revision.priceUnit,
      isNegotiable: revision.isNegotiable,
      publicAddress: revision.publicAddress ?? '',
      area: revision.area ?? 0,
      bedrooms: revision.bedrooms,
      bathrooms: revision.bathrooms,
      floors: revision.floors,
      frontage: revision.frontage,
      direction: revision.direction,
      legalStatus: revision.legalStatus ?? 'OTHER',
      category: {
        slug: category.slug,
        name: category.name,
        group: category.group,
      },
      code: null,
      badge: null,
      isVerified: false,
      projectName: null,
      highlights: null,
      legalNote: null,
      photoUrls: publication?.photoUrls ?? [],
      map: publication?.mapPin ?? null,
      advisor: null,
      locations: this.store
        .locationChain(revision.locationId)
        .map(({ level, slug, name }) => ({ level, slug, name })),
    });
  }

  private matches(
    record: PublicListingRecord,
    listing: ListingRecord,
    filter: PublicListingFilter,
  ): boolean {
    const revision = this.store.revisions.get(
      listing.currentApprovedRevisionId ?? '',
    );
    const chainIds = revision
      ? this.store
          .locationChain(revision.locationId)
          .map((location) => location.id)
      : [];
    const price = record.priceAmount;
    return (
      (!filter.categorySlug || record.category.slug === filter.categorySlug) &&
      (!filter.categoryGroup ||
        record.category.group === filter.categoryGroup) &&
      (!filter.locationId || chainIds.includes(filter.locationId)) &&
      (!filter.transactionType ||
        record.transactionType === filter.transactionType) &&
      (filter.minPrice === undefined ||
        (price !== null && price >= filter.minPrice)) &&
      (filter.maxPrice === undefined ||
        (price !== null && price <= filter.maxPrice)) &&
      (filter.minArea === undefined || record.area >= filter.minArea) &&
      (filter.maxArea === undefined || record.area <= filter.maxArea)
    );
  }

  async list(filter: PublicListingFilter): Promise<Page<PublicListingRecord>> {
    const compare: Record<
      PublicListingFilter['sort'],
      (a: PublicListingRecord, b: PublicListingRecord) => number
    > = {
      newest: (a, b) => b.publishedAt.getTime() - a.publishedAt.getTime(),
      price_asc: (a, b) =>
        (a.priceAmount ?? Infinity) - (b.priceAmount ?? Infinity),
      price_desc: (a, b) =>
        (b.priceAmount ?? -Infinity) - (a.priceAmount ?? -Infinity),
      area_desc: (a, b) => b.area - a.area,
    };
    const matching = [...this.store.listings.values()]
      .flatMap((listing) => {
        const record = this.toRecord(listing);
        return record && this.matches(record, listing, filter) ? [record] : [];
      })
      .sort(compare[filter.sort]);
    const start = (filter.page - 1) * filter.pageSize;
    return toPage(
      matching.slice(start, start + filter.pageSize),
      matching.length,
      filter.page,
      filter.pageSize,
    );
  }

  async findBySlug(slug: string): Promise<PublicListingRecord | null> {
    const listing = [...this.store.listings.values()].find(
      (candidate) => candidate.slug === slug,
    );
    return listing ? this.toRecord(listing) : null;
  }
}

export class InMemoryModerationRepository extends ModerationRepository {
  constructor(private readonly store: InMemoryRealEstateStore) {
    super();
  }

  async listQueue(
    page: number,
    pageSize: number,
  ): Promise<Page<ModerationQueueItem>> {
    const items = [...this.store.revisions.values()]
      .filter((revision) => revision.status === 'SUBMITTED')
      .sort(
        (a, b) =>
          (a.submittedAt?.getTime() ?? 0) - (b.submittedAt?.getTime() ?? 0),
      )
      .map((revision) => {
        const listing = this.store.listings.get(revision.listingId)!;
        return {
          revisionId: revision.id,
          listingId: listing.id,
          revisionNumber: revision.revisionNumber,
          title: revision.title ?? '',
          memberId: listing.memberId,
          transactionType: listing.transactionType,
          submittedAt: revision.submittedAt!,
          isUpdateOfPublishedListing:
            listing.currentApprovedRevisionId !== null,
        };
      });
    const start = (page - 1) * pageSize;
    return toPage(
      items.slice(start, start + pageSize),
      items.length,
      page,
      pageSize,
    );
  }

  async findForReview(revisionId: string): Promise<ReviewRecord | null> {
    const revision = this.store.revisions.get(revisionId);
    const listing = revision
      ? this.store.listings.get(revision.listingId)
      : undefined;
    if (!revision || !listing) return null;
    return copy({
      listing,
      revision,
      approvedRevision: listing.currentApprovedRevisionId
        ? (this.store.revisions.get(listing.currentApprovedRevisionId) ?? null)
        : null,
      decisions: this.store.decisionsOf(listing.id),
    });
  }

  async recordDecision(input: DecisionWrite): Promise<DecisionResult> {
    const revision = this.store.revisions.get(input.revisionId);
    const listing = this.store.listings.get(input.listingId);
    if (!revision || !listing || revision.status !== 'SUBMITTED')
      return 'already-decided';
    const slugTaken =
      input.slug !== null &&
      listing.slug === null &&
      [...this.store.listings.values()].some(
        (other) => other.slug === input.slug,
      );
    if (slugTaken) return 'slug-taken';

    Object.assign(revision, {
      status: input.plan.revisionStatus,
      updatedAt: input.now,
    });
    const decisionId = randomUUID();
    this.store.decisions.set(decisionId, {
      id: decisionId,
      revisionId: revision.id,
      revisionNumber: revision.revisionNumber,
      moderatorId: input.moderatorId,
      decision: input.decision,
      reasonCode: input.reasonCode,
      checklist: input.checklist,
      internalNote: input.internalNote,
      memberFeedback: input.memberFeedback,
      decidedAt: input.now,
    });

    if (input.decision === 'APPROVED') {
      if (input.plan.supersededRevisionId) {
        const previous = this.store.revisions.get(
          input.plan.supersededRevisionId,
        );
        if (previous)
          Object.assign(previous, {
            status: 'SUPERSEDED',
            updatedAt: input.now,
          });
      }
      const previous = this.store.publications.get(revision.id);
      if (input.publication)
        this.store.publications.set(revision.id, {
          photoUrls: input.publication.photoUrls ?? previous?.photoUrls ?? null,
          mapPin: input.publication.mapPin ?? previous?.mapPin ?? null,
        });
      Object.assign(listing, {
        status: input.plan.listingStatus,
        currentApprovedRevisionId: revision.id,
        slug: listing.slug ?? input.slug,
        publishedAt: input.publishedAt,
        ...(input.publication ? { expiresAt: input.publication.expiresAt } : {}),
        updatedAt: input.now,
      });
      const property = this.store.properties.get(listing.propertyId);
      if (property) property.syncedFromRevisionId = revision.id;
    } else {
      Object.assign(listing, {
        status: input.plan.listingStatus,
        ...(input.decision === 'REJECTED' ? { rejectedAt: input.now } : {}),
        updatedAt: input.now,
      });
    }
    return 'recorded';
  }
}

function matchesStatus(
  listing: ListingRecord,
  status: MemberListingStatus | undefined,
  now: Date,
): boolean {
  if (!status) return true;
  if (status === 'EXPIRED') return isExpired(listing, now);
  return listing.status === status && !isExpired(listing, now);
}

export class InMemoryMediaRepository extends MediaRepository {
  constructor(private readonly store: InMemoryRealEstateStore) {
    super();
  }

  async listForListing(listingId: string): Promise<MediaRecord[]> {
    return [...this.store.media.values()]
      .filter((media) => media.listingId === listingId && !media.deletedAt)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map(copy);
  }

  async findInListing(
    listingId: string,
    mediaId: string,
  ): Promise<MediaRecord | null> {
    const media = this.store.media.get(mediaId);
    return media && media.listingId === listingId && !media.deletedAt
      ? copy(media)
      : null;
  }

  async create(media: NewMedia, now: Date): Promise<MediaRecord> {
    const record: MediaRecord = { ...media, createdAt: now, deletedAt: null };
    this.store.media.set(record.id, record);
    return copy(record);
  }

  async softDelete(mediaId: string, now: Date): Promise<boolean> {
    const media = this.store.media.get(mediaId);
    if (!media || media.deletedAt) return false;
    const using = [...this.store.revisions.values()].filter((revision) =>
      revision.mediaIds.includes(mediaId),
    );
    if (using.some((revision) => revision.status !== 'DRAFT')) return false;
    for (const revision of using)
      revision.mediaIds = revision.mediaIds.filter((id) => id !== mediaId);
    media.deletedAt = now;
    return true;
  }

  async findPublic(mediaId: string, now: Date): Promise<MediaRecord | null> {
    const media = this.store.media.get(mediaId);
    if (!media || media.deletedAt) return null;
    const visible = [...this.store.listings.values()].some((listing) => {
      if (listing.status !== 'PUBLISHED' || isExpired(listing, now)) return false;
      const revision = this.store.revisions.get(
        listing.currentApprovedRevisionId ?? '',
      );
      return revision?.mediaIds.includes(mediaId) ?? false;
    });
    return visible ? copy(media) : null;
  }

  /** Thêm ảnh trực tiếp vào kho của tin (bỏ qua bước xử lý ảnh). */
  seed(listingId: string, uploadedBy: string, count: number): string[] {
    return Array.from({ length: count }, (_, index) => {
      const id = randomUUID();
      this.store.media.set(id, {
        id,
        listingId,
        uploadedBy,
        storageKey: `listings/${listingId}/${id}.webp`,
        thumbKey: `listings/${listingId}/${id}-thumb.webp`,
        contentType: 'image/webp',
        width: 1600,
        height: 1200,
        sizeBytes: 1000 + index,
        sha256: randomUUID().replaceAll('-', '').padEnd(64, '0'),
        createdAt: new Date(this.store.now().getTime() + index),
        deletedAt: null,
      });
      return id;
    });
  }
}

/** Geocoder giả: trả kết quả đã đặt trước, ghi lại truy vấn. */
export class FakeGeocoder extends Geocoder {
  readonly queries: string[] = [];
  results: GeocodeResult[] = [
    { label: 'Chợ Bến Thành, Quận 1, Thành phố Hồ Chí Minh', lat: 10.7725, lng: 106.698 },
  ];

  async search(query: string): Promise<GeocodeResult[]> {
    this.queries.push(query);
    return copy(this.results);
  }

  async reverse(lat: number, lng: number): Promise<GeocodeResult | null> {
    this.queries.push(`${lat},${lng}`);
    return { label: 'Phường Bến Thành, Thành phố Hồ Chí Minh', lat, lng };
  }
}

/** Kho tệp in-memory: URL ký có dạng https://storage.test/<key>?ttl=<giây>. */
export class InMemoryMediaStorage extends MediaStorage {
  readonly files = new Map<string, { body: Buffer; contentType: string }>();
  failPuts = false;

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    if (this.failPuts) throw new Error('storage down');
    this.files.set(key, { body, contentType });
  }

  async signedUrl(key: string, ttlSeconds: number): Promise<string> {
    return `https://storage.test/${key}?ttl=${ttlSeconds}`;
  }

  async remove(keys: string[]): Promise<void> {
    for (const key of keys) this.files.delete(key);
  }
}

export class InMemoryAdminListingsQuery extends AdminListingsQuery {
  constructor(private readonly store: InMemoryRealEstateStore) {
    super();
  }

  async list(
    filter: AdminListingFilter,
  ): Promise<{ items: AdminListingItem[]; total: number }> {
    const q = filter.q?.toLowerCase();
    const rows = [...this.store.listings.values()]
      .map((listing) => this.store.aggregate(listing))
      .filter(({ listing }) => !filter.status || listing.status === filter.status)
      .filter(
        ({ listing }) =>
          !filter.transactionType ||
          listing.transactionType === filter.transactionType,
      )
      .filter(({ listing }) => !filter.memberId || listing.memberId === filter.memberId)
      .filter(
        ({ listing }) =>
          !q ||
          this.store
            .revisionsOf(listing.id)
            .some((revision) => revision.title?.toLowerCase().includes(q)),
      )
      .sort(
        (a, b) =>
          b.listing.updatedAt.getTime() - a.listing.updatedAt.getTime() ||
          a.listing.id.localeCompare(b.listing.id),
      );
    const start = (filter.page - 1) * filter.pageSize;
    return {
      total: rows.length,
      items: rows.slice(start, start + filter.pageSize).map(({ listing, latestRevision }) => ({
        id: listing.id,
        code: null,
        status: listing.status,
        transactionType: listing.transactionType,
        slug: listing.slug,
        title: latestRevision.title,
        priceAmount: latestRevision.priceAmount,
        priceUnit: latestRevision.priceUnit,
        area: latestRevision.area,
        member: { id: listing.memberId, displayName: null },
        revisionNumber: latestRevision.revisionNumber,
        revisionStatus: latestRevision.status,
        pendingRevisionId:
          latestRevision.status === 'SUBMITTED' ? latestRevision.id : null,
        submittedAt: listing.submittedAt?.toISOString() ?? null,
        publishedAt: listing.publishedAt?.toISOString() ?? null,
        expiresAt: listing.expiresAt?.toISOString() ?? null,
        createdAt: listing.createdAt.toISOString(),
        updatedAt: listing.updatedAt.toISOString(),
      })),
    };
  }
}

export function createRealEstateFakes(now?: () => Date) {
  const store = new InMemoryRealEstateStore(now);
  return {
    store,
    media: new InMemoryMediaRepository(store),
    mediaStorage: new InMemoryMediaStorage(),
    geocoder: new FakeGeocoder(),
    categories: new InMemoryCategoriesRepository(store),
    locations: new InMemoryLocationsRepository(store),
    listings: new InMemoryListingsRepository(store),
    publicListings: new InMemoryPublicListingsQuery(store),
    moderation: new InMemoryModerationRepository(store),
    adminListings: new InMemoryAdminListingsQuery(store),
  };
}

export type RealEstateFakes = ReturnType<typeof createRealEstateFakes>;
