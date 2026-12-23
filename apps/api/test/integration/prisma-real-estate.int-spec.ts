import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../src/database/prisma.service.js';
import { SystemClock } from '../../src/modules/identity/shared/clock.js';
import { PrismaUsersRepository } from '../../src/modules/identity/users/prisma-users.repository.js';
import { UserDirectory } from '../../src/modules/identity/users/user-directory.js';
import { PrismaCategoriesRepository } from '../../src/modules/real-estate/categories/prisma-categories.repository.js';
import { planDecision } from '../../src/modules/real-estate/listings/listing-state.js';
import { MemberListingsService } from '../../src/modules/real-estate/listings/member-listings.service.js';
import { PrismaListingsRepository } from '../../src/modules/real-estate/listings/prisma-listings.repository.js';
import { PrismaPublicListingsQuery } from '../../src/modules/real-estate/listings/prisma-public-listings.query.js';
import { PublicListingsService } from '../../src/modules/real-estate/listings/public-listings.service.js';
import { PrismaLocationsRepository } from '../../src/modules/real-estate/locations/prisma-locations.repository.js';
import { CHECKLIST_ITEMS } from '../../src/modules/real-estate/moderation/checklist.js';
import { ModerationService } from '../../src/modules/real-estate/moderation/moderation.service.js';
import { PrismaModerationRepository } from '../../src/modules/real-estate/moderation/prisma-moderation.repository.js';
import { RealEstateError } from '../../src/modules/real-estate/shared/real-estate-error.js';
import { ListingMediaService } from '../../src/modules/real-estate/media/listing-media.service.js';
import { mediaKeys } from '../../src/modules/real-estate/media/media-storage.js';
import { PrismaMediaRepository } from '../../src/modules/real-estate/media/prisma-media.repository.js';
import { InMemoryMediaStorage } from '../support/real-estate-fakes.js';
import { InMemoryAuditTrail, InMemoryNotifier } from '../support/platform-fakes.js';
import { createTestConfig } from '../test-config.js';

// Chạy trên PostgreSQL cục bộ đã áp dụng migration (xem setup-integration.ts). Mỗi lần chạy dùng dữ liệu
// có hậu tố ngẫu nhiên nên không phụ thuộc trạng thái cũ và không cần xóa dữ liệu.

const RUN = randomUUID().slice(0, 8);
const CHECKLIST = CHECKLIST_ITEMS.map((code) => ({ code, passed: true }));
const PRIVATE_VALUES = [
  `12 Lê Lợi ${RUN}`,
  '0900000111',
  `Chủ nhà ${RUN}`,
  `Ghi chú nhân viên ${RUN}`,
  '10.773100',
  '106.700400',
];

const prisma = new PrismaService(
  createTestConfig({ database: { url: process.env.TEST_DATABASE_URL ?? '' } }),
);
const clock = new SystemClock();
const users = new PrismaUsersRepository(prisma);
const listingsRepository = new PrismaListingsRepository(prisma);
const moderationRepository = new PrismaModerationRepository(prisma);
const mediaRepository = new PrismaMediaRepository(prisma);
const listingMedia = new ListingMediaService(
  mediaRepository,
  new InMemoryMediaStorage(),
  listingsRepository,
  clock,
  createTestConfig(),
);
const memberListings = new MemberListingsService(
  listingsRepository,
  new PrismaCategoriesRepository(prisma),
  new PrismaLocationsRepository(prisma),
  clock,
  listingMedia,
);
const moderation = new ModerationService(
  moderationRepository,
  new UserDirectory(users),
  clock,
  listingMedia,
  createTestConfig(),
  new InMemoryNotifier(),
  new InMemoryAuditTrail(),
);

/** Thêm 3 ảnh thẳng vào listing_media (bỏ qua xử lý ảnh) và gắn vào bản nháp. */
async function attachPhotos(listingId: string, memberId: string) {
  const mediaIds: string[] = [];
  for (let index = 0; index < 3; index += 1) {
    const id = randomUUID();
    await mediaRepository.create(
      {
        id,
        listingId,
        uploadedBy: memberId,
        ...mediaKeys(listingId, id),
        contentType: 'image/webp',
        width: 1600,
        height: 1200,
        sizeBytes: 1000,
        sha256: randomUUID().replaceAll('-', '').padEnd(64, '0'),
      },
      new Date(),
    );
    mediaIds.push(id);
  }
  await memberListings.update(memberId, listingId, { mediaIds });
}
const publicListings = new PublicListingsService(
  new PrismaPublicListingsQuery(prisma),
);

let ids: {
  member: string;
  other: string;
  admin: string;
  employee: string;
  houseCategory: string;
  landCategory: string;
  province: string;
  ward: string;
};

async function createUser(label: string, roleCodes: string[]): Promise<string> {
  const user = await prisma.user.create({
    data: {
      email: `${label}-${RUN}@example.test`,
      normalizedEmail: `${label}-${RUN}@example.test`,
      passwordHash: 'not-a-real-hash',
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
      profile: { create: { displayName: `${label} ${RUN}` } },
      roles: {
        create: await Promise.all(
          roleCodes.map(async (code) => ({
            roleId: (await prisma.role.findUniqueOrThrow({ where: { code } }))
              .id,
          })),
        ),
      },
    },
  });
  return user.id;
}

function completeInput(overrides: Record<string, unknown> = {}) {
  return {
    transactionType: 'SALE' as const,
    categoryId: ids.houseCategory,
    locationId: ids.ward,
    title: `Nhà phố tích hợp ${RUN}`,
    description: 'Mô tả kiểm thử tích hợp.',
    priceAmount: 8_500_000_000,
    publicAddress: 'Đường Lê Lợi',
    area: 62.5,
    bedrooms: 4,
    legalStatus: 'PINK_BOOK' as const,
    fullAddress: `12 Lê Lợi ${RUN}`,
    latitude: 10.7731,
    longitude: 106.7004,
    ownerName: `Chủ nhà ${RUN}`,
    ownerPhone: '0900000111',
    noteForStaff: `Ghi chú nhân viên ${RUN}`,
    ...overrides,
  };
}

async function submitted(
  overrides: Record<string, unknown> = {},
  memberId = ids.member,
) {
  const created = await memberListings.create(
    memberId,
    completeInput(overrides),
  );
  await attachPhotos(created.id, memberId);
  await memberListings.submit(memberId, created.id);
  const revision = await prisma.listingRevision.findFirstOrThrow({
    where: { listingId: created.id },
    orderBy: { revisionNumber: 'desc' },
  });
  return { listingId: created.id, revisionId: revision.id };
}

async function expectCode(promise: Promise<unknown>, code: string) {
  const error = await promise.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(RealEstateError);
  expect((error as RealEstateError).code).toBe(code);
}

beforeAll(async () => {
  const province = await prisma.location.create({
    data: {
      code: `P${RUN}`,
      slug: `tinh-${RUN}`,
      name: `Tỉnh ${RUN}`,
      level: 'PROVINCE',
    },
  });
  const ward = await prisma.location.create({
    data: {
      code: `W${RUN}`,
      slug: `phuong-${RUN}`,
      name: `Phường ${RUN}`,
      level: 'WARD',
      parentId: province.id,
    },
  });
  ids = {
    member: await createUser('member', ['MEMBER']),
    other: await createUser('other', ['MEMBER']),
    admin: await createUser('admin', ['MEMBER', 'ADMIN']),
    employee: await createUser('employee', ['MEMBER', 'EMPLOYEE']),
    houseCategory: (
      await prisma.category.findUniqueOrThrow({ where: { slug: 'nha-rieng' } })
    ).id,
    landCategory: (
      await prisma.category.findUniqueOrThrow({ where: { slug: 'dat-nen' } })
    ).id,
    province: province.id,
    ward: ward.id,
  };
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('Prisma repositories trên PostgreSQL thật', () => {
  it('permission kiểm duyệt: ADMIN có, EMPLOYEE không được cấp mặc định', async () => {
    expect((await users.findById(ids.admin))?.permissions).toContain(
      'real_estate.listings.moderate',
    );
    expect((await users.findById(ids.employee))?.permissions).not.toContain(
      'real_estate.listings.moderate',
    );
  });

  it('category seed và kiểm tra loại giao dịch: Đất nền chỉ cho bán', async () => {
    await expectCode(
      memberListings.create(ids.member, {
        transactionType: 'RENT',
        categoryId: ids.landCategory,
        locationId: ids.ward,
      }),
      'TRANSACTION_TYPE_NOT_ALLOWED',
    );
  });

  it('tạo bản nháp: property + listing + revision trong một transaction; thành viên khác không đọc được', async () => {
    const created = await memberListings.create(ids.member, {
      transactionType: 'SALE',
      categoryId: ids.houseCategory,
      locationId: ids.ward,
    });
    const listing = await prisma.listing.findUniqueOrThrow({
      where: { id: created.id },
      include: { property: true, revisions: true },
    });
    expect(listing).toMatchObject({
      status: 'DRAFT',
      memberId: ids.member,
      property: { ownerId: ids.member },
    });
    expect(listing.revisions).toHaveLength(1);
    await expectCode(
      memberListings.get(ids.other, created.id),
      'LISTING_NOT_FOUND',
    );
    await expectCode(
      memberListings.submit(ids.member, created.id),
      'LISTING_INCOMPLETE',
    );
  });

  it('database tự chặn revision đã gửi duyệt nhưng thiếu dữ liệu (check constraint)', async () => {
    const created = await memberListings.create(ids.member, {
      transactionType: 'SALE',
      categoryId: ids.houseCategory,
      locationId: ids.ward,
    });
    const revision = await prisma.listingRevision.findFirstOrThrow({
      where: { listingId: created.id },
    });
    await expect(
      prisma.listingRevision.update({
        where: { id: revision.id },
        data: { status: 'SUBMITTED', submittedAt: new Date() },
      }),
    ).rejects.toThrow();
  });

  it('gửi duyệt khóa revision; duyệt cập nhật listing, slug, property và lưu quyết định', async () => {
    const { listingId, revisionId } = await submitted();
    await expectCode(
      memberListings.update(ids.member, listingId, {
        title: 'Sửa lén khi chờ duyệt',
      }),
      'REVISION_LOCKED',
    );

    await moderation.approve(ids.admin, revisionId, {
      checklist: CHECKLIST,
      internalNote: `Nội bộ ${RUN}`,
    });
    const listing = await prisma.listing.findUniqueOrThrow({
      where: { id: listingId },
      include: { property: true },
    });
    expect(listing).toMatchObject({
      status: 'PUBLISHED',
      currentApprovedRevisionId: revisionId,
    });
    expect(listing.slug).toMatch(
      new RegExp(`^nha-pho-tich-hop-${RUN}-[a-z0-9]{8}$`),
    );
    expect(Number(listing.property.area)).toBe(62.5);
    expect(listing.property.fullAddress).toBe(`12 Lê Lợi ${RUN}`);
    const decision = await prisma.moderationDecision.findUniqueOrThrow({
      where: { revisionId },
    });
    expect(decision).toMatchObject({
      moderatorId: ids.admin,
      decision: 'APPROVED',
      internalNote: `Nội bộ ${RUN}`,
    });
  });

  it('public query chỉ trả revision đã duyệt, không có dữ liệu nội bộ; bản cũ vẫn công khai khi bản mới chờ/bị từ chối', async () => {
    const draft = await memberListings.create(
      ids.member,
      completeInput({ title: `Tin chưa duyệt ${RUN}` }),
    );
    const { listingId, revisionId } = await submitted({
      title: `Tin công khai ${RUN}`,
    });
    await moderation.approve(ids.admin, revisionId, { checklist: CHECKLIST });
    const slug = (
      await prisma.listing.findUniqueOrThrow({ where: { id: listingId } })
    ).slug!;

    await memberListings.update(ids.member, listingId, {
      title: `Bản mới chưa duyệt ${RUN}`,
    });
    await memberListings.submit(ids.member, listingId);
    expect((await publicListings.getBySlug(slug)).title).toBe(
      `Tin công khai ${RUN}`,
    );

    const pending = await prisma.listingRevision.findFirstOrThrow({
      where: { listingId, status: 'SUBMITTED' },
    });
    await moderation.reject(ids.admin, pending.id, {
      checklist: [],
      reasonCode: 'OTHER',
      memberFeedback: 'Không phù hợp quy định.',
    });
    expect((await publicListings.getBySlug(slug)).title).toBe(
      `Tin công khai ${RUN}`,
    );

    const page = await publicListings.list({
      locationId: ids.province,
      sort: 'newest',
      page: 1,
      pageSize: 50,
    });
    const serialized = JSON.stringify([
      page,
      await publicListings.getBySlug(slug),
    ]);
    expect(serialized).toContain(`Tin công khai ${RUN}`);
    expect(serialized).not.toContain(`Tin chưa duyệt ${RUN}`);
    expect(serialized).not.toContain(draft.id);
    for (const value of PRIVATE_VALUES) expect(serialized).not.toContain(value);
    for (const key of [
      'memberId',
      'propertyId',
      'ownerName',
      'ownerPhone',
      'fullAddress',
      'latitude',
      'internalNote',
    ]) {
      expect(serialized).not.toContain(`"${key}"`);
    }
  });

  it('yêu cầu chỉnh sửa: thành viên thấy feedback, sửa tạo revision mới và gửi lại được', async () => {
    const { listingId, revisionId } = await submitted();
    await moderation.requestChanges(ids.admin, revisionId, {
      checklist: [],
      reasonCode: 'INCOMPLETE_INFORMATION',
      memberFeedback: 'Vui lòng bổ sung số tầng.',
      internalNote: `Bí mật ${RUN}`,
    });
    const detail = await memberListings.get(ids.member, listingId);
    expect(detail).toMatchObject({
      status: 'CHANGES_REQUESTED',
      latestFeedback: { memberFeedback: 'Vui lòng bổ sung số tầng.' },
    });
    expect(JSON.stringify(detail)).not.toContain(`Bí mật ${RUN}`);

    const edited = await memberListings.update(ids.member, listingId, {
      floors: 3,
    });
    expect(edited.workingRevision).toMatchObject({
      revisionNumber: 2,
      status: 'DRAFT',
    });
    await expect(
      memberListings.submit(ids.member, listingId),
    ).resolves.toMatchObject({ status: 'PENDING_REVIEW' });
  });

  it('hai quyết định đồng thời trên database thật: một thành công, một bị từ chối', async () => {
    const { listingId, revisionId } = await submitted();
    const results = await Promise.allSettled([
      moderation.approve(ids.admin, revisionId, { checklist: CHECKLIST }),
      moderation.reject(ids.admin, revisionId, {
        checklist: [],
        reasonCode: 'OTHER',
        memberFeedback: 'Từ chối đồng thời.',
      }),
    ]);
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    const failure = results.find(
      (result) => result.status === 'rejected',
    ) as PromiseRejectedResult;
    expect((failure.reason as RealEstateError).code).toBe(
      'MODERATION_ALREADY_DECIDED',
    );

    expect(
      await prisma.moderationDecision.count({ where: { revisionId } }),
    ).toBe(1);
    const revision = await prisma.listingRevision.findUniqueOrThrow({
      where: { id: revisionId },
    });
    const listing = await prisma.listing.findUniqueOrThrow({
      where: { id: listingId },
    });
    expect(`${listing.status}/${revision.status}`).toBe(
      revision.status === 'APPROVED'
        ? 'PUBLISHED/APPROVED'
        : 'REJECTED/REJECTED',
    );
  });

  it('transaction rollback: lỗi giữa chừng không để lại quyết định hay trạng thái dở dang', async () => {
    const { listingId, revisionId } = await submitted();
    const review = await moderationRepository.findForReview(revisionId);
    const plan = planDecision(review!.listing, review!.revision, 'APPROVED');

    // slug = null với listing chưa có slug vi phạm listings_published_has_approved_revision_chk ở bước cuối.
    await expect(
      moderationRepository.recordDecision({
        listingId,
        revisionId,
        moderatorId: ids.admin,
        decision: 'APPROVED',
        reasonCode: null,
        checklist: CHECKLIST,
        internalNote: null,
        memberFeedback: null,
        plan,
        slug: null,
        publishedAt: new Date(),
        publication: null,
        now: new Date(),
      }),
    ).rejects.toThrow();

    expect(
      await prisma.moderationDecision.count({ where: { revisionId } }),
    ).toBe(0);
    expect(
      (
        await prisma.listingRevision.findUniqueOrThrow({
          where: { id: revisionId },
        })
      ).status,
    ).toBe('SUBMITTED');
    expect(
      (await prisma.listing.findUniqueOrThrow({ where: { id: listingId } }))
        .status,
    ).toBe('PENDING_REVIEW');
  });

  it('không tự duyệt tin của mình; không lưu trữ khi đang chờ duyệt', async () => {
    const own = await submitted({}, ids.admin);
    await expectCode(
      moderation.approve(ids.admin, own.revisionId, { checklist: CHECKLIST }),
      'MODERATION_SELF_REVIEW',
    );
    await expectCode(
      memberListings.archive(ids.admin, own.listingId),
      'LISTING_INVALID_STATE',
    );

    const draft = await memberListings.create(ids.member, completeInput());
    await expect(
      memberListings.archive(ids.member, draft.id),
    ).resolves.toMatchObject({ status: 'ARCHIVED' });
  });

  it('hàng chờ, phân trang và sắp xếp theo giá trên dữ liệu thật', async () => {
    for (const price of [3_000_000_000, 1_000_000_000]) {
      const { revisionId } = await submitted({
        title: `Sắp xếp ${price} ${RUN}`,
        priceAmount: price,
      });
      await moderation.approve(ids.admin, revisionId, { checklist: CHECKLIST });
    }
    const queue = await moderation.queue(1, 50);
    expect(
      queue.items.every((item) => item.submittedAt <= new Date().toISOString()),
    ).toBe(true);

    const sorted = await publicListings.list({
      locationId: ids.ward,
      sort: 'price_asc',
      page: 1,
      pageSize: 50,
    });
    const prices = sorted.items.map((item) => item.price.amount ?? Infinity);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    const firstPage = await publicListings.list({
      locationId: ids.ward,
      sort: 'newest',
      page: 1,
      pageSize: 1,
    });
    expect(firstPage.items).toHaveLength(1);
    expect(firstPage.totalPages).toBe(firstPage.totalItems);
  });
});
