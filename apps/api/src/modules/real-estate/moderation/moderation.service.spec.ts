import {
  createRealEstateServices,
  PASSING_CHECKLIST,
  publishListing,
  submitCompleteListing,
  attachPhotos,
} from '../../../../test/support/real-estate-services.js';
import { RealEstateError } from '../shared/real-estate-error.js';

async function expectCode(promise: Promise<unknown>, code: string) {
  const error = await promise.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(RealEstateError);
  expect((error as RealEstateError).code).toBe(code);
}

const REJECTION = {
  checklist: PASSING_CHECKLIST.slice(0, 2),
  reasonCode: 'CONTACT_INFO_IN_CONTENT' as const,
  memberFeedback: 'Mô tả chứa số điện thoại, vui lòng xóa.',
  internalNote: 'Đã gọi chủ nhà xác minh',
};

describe('ModerationService', () => {
  it('hàng chờ liệt kê revision đang chờ duyệt, cũ nhất trước, kèm tên thành viên', async () => {
    const services = createRealEstateServices();
    const first = await submitCompleteListing(services);
    services.clock.advanceMinutes(5);
    await submitCompleteListing(services, { title: 'Tin thứ hai' });

    const queue = await services.moderation.queue(1, 20);
    expect(queue.totalItems).toBe(2);
    expect(queue.items[0]).toMatchObject({
      revisionId: first.revisionId,
      member: { displayName: 'Thành viên A' },
    });
  });

  it('xem đầy đủ dữ liệu kiểm duyệt, gồm thông tin nội bộ của tin', async () => {
    const services = createRealEstateServices();
    const { revisionId } = await submitCompleteListing(services);
    const review = await services.moderation.review(revisionId);

    expect(review.revision.content).toMatchObject({
      fullAddress: '12 Đường Lê Lợi, Phường Bến Nghé',
      ownerPhone: '0900000111',
    });
    expect(review.member).toEqual({
      id: services.users.member.id,
      displayName: 'Thành viên A',
      email: 'member@example.test',
    });
    expect(review.publishedRevision).toBeNull();
  });

  it('duyệt: cập nhật revision đang công khai, trạng thái PUBLISHED, sinh slug và lưu thông tin người duyệt', async () => {
    const services = createRealEstateServices();
    const { listingId, revisionId } = await submitCompleteListing(services);

    const result = await services.moderation.approve(
      services.users.moderator.id,
      revisionId,
      {
        checklist: PASSING_CHECKLIST,
        internalNote: 'Đã kiểm tra sổ',
      },
    );
    expect(result).toEqual({
      revisionId,
      decision: 'APPROVED',
      listingStatus: 'PUBLISHED',
    });

    const listing = services.store.listings.get(listingId)!;
    expect(listing).toMatchObject({
      status: 'PUBLISHED',
      currentApprovedRevisionId: revisionId,
      publishedAt: services.clock.now(),
    });
    expect(listing.slug).toMatch(
      /^nha-pho-3-tang-gan-cho-ben-thanh-[a-z0-9]{8}$/,
    );
    const [decision] = services.store.decisionsOf(listingId);
    expect(decision).toMatchObject({
      moderatorId: services.users.moderator.id,
      decision: 'APPROVED',
      internalNote: 'Đã kiểm tra sổ',
      decidedAt: services.clock.now(),
    });
  });

  it('báo kết quả cho thành viên qua thông báo trong ứng dụng và ghi nhật ký kiểm toán', async () => {
    const services = createRealEstateServices();
    const first = await submitCompleteListing(services);
    await services.moderation.approve(services.users.moderator.id, first.revisionId, { checklist: PASSING_CHECKLIST });
    const second = await submitCompleteListing(services, { title: 'Tin cần sửa' });
    await services.moderation.reject(services.users.moderator.id, second.revisionId, REJECTION);

    const received = services.notifier.forUser(services.users.member.id);
    expect(received.map((item) => item.type)).toEqual(['LISTING_APPROVED', 'LISTING_REJECTED']);
    expect(received.every((item) => item.link === '/tai-khoan/tin-dang')).toBe(true);
    expect(services.audit.entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ action: 'LISTING_APPROVED', actorId: services.users.moderator.id, targetId: first.listingId }),
        expect.objectContaining({ action: 'LISTING_REJECTED', targetId: second.listingId }),
      ]),
    );
  });

  it('duyệt cần checklist đầy đủ và đạt', async () => {
    const services = createRealEstateServices();
    const { revisionId } = await submitCompleteListing(services);
    await expectCode(
      services.moderation.approve(services.users.moderator.id, revisionId, {
        checklist: PASSING_CHECKLIST.slice(1),
      }),
      'MODERATION_CHECKLIST_INCOMPLETE',
    );
  });

  it('từ chối lưu lý do và feedback; trạng thái REJECTED; thành viên sửa và gửi lại được', async () => {
    const services = createRealEstateServices();
    const { listingId, revisionId } = await submitCompleteListing(services);

    await services.moderation.reject(
      services.users.moderator.id,
      revisionId,
      REJECTION,
    );
    const listing = services.store.listings.get(listingId)!;
    expect(listing).toMatchObject({
      status: 'REJECTED',
      rejectedAt: services.clock.now(),
      currentApprovedRevisionId: null,
    });
    expect(services.store.decisionsOf(listingId)[0]).toMatchObject({
      reasonCode: 'CONTACT_INFO_IN_CONTENT',
      memberFeedback: REJECTION.memberFeedback,
      internalNote: REJECTION.internalNote,
    });

    await services.memberListings.update(services.users.member.id, listingId, {
      description: 'Đã xóa số điện thoại',
    });
    await expect(
      services.memberListings.submit(services.users.member.id, listingId),
    ).resolves.toMatchObject({ status: 'PENDING_REVIEW' });
  });

  it('moderator không được tự duyệt tin của chính mình', async () => {
    const services = createRealEstateServices();
    const created = await services.memberListings.create(
      services.users.moderator.id,
      {
        transactionType: 'SALE',
        categoryId: services.catalog.house.id,
        locationId: services.catalog.ward.id,
      },
    );
    await services.memberListings.update(
      services.users.moderator.id,
      created.id,
      {
        title: 'Tin của nhân viên',
        description: 'Mô tả',
        priceAmount: 1_000_000_000,
        area: 50,
        legalStatus: 'PINK_BOOK',
        publicAddress: 'Đường A',
        fullAddress: '1 Đường A',
        ownerName: 'Chủ',
        ownerPhone: '0900000222',
        latitude: 10.78,
        longitude: 106.7,
      },
    );
    await attachPhotos(services, created.id, 3, services.users.moderator.id);
    await services.memberListings.submit(
      services.users.moderator.id,
      created.id,
    );
    const revisionId = services.store.revisionsOf(created.id)[0].id;

    await expectCode(
      services.moderation.approve(services.users.moderator.id, revisionId, {
        checklist: PASSING_CHECKLIST,
      }),
      'MODERATION_SELF_REVIEW',
    );
  });

  it('không quyết định lại revision đã có quyết định; revision không tồn tại báo 404', async () => {
    const services = createRealEstateServices();
    const { revisionId } = await submitCompleteListing(services);
    await services.moderation.approve(services.users.moderator.id, revisionId, {
      checklist: PASSING_CHECKLIST,
    });

    await expectCode(
      services.moderation.reject(
        services.users.moderator.id,
        revisionId,
        REJECTION,
      ),
      'LISTING_INVALID_STATE',
    );
    await expectCode(
      services.moderation.review('00000000-0000-4000-8000-000000000000'),
      'REVISION_NOT_FOUND',
    );
  });

  it('hai quyết định đồng thời: chỉ một thành công, không có trạng thái mâu thuẫn', async () => {
    const services = createRealEstateServices();
    const { listingId, revisionId } = await submitCompleteListing(services);

    const results = await Promise.allSettled([
      services.moderation.approve(services.users.moderator.id, revisionId, {
        checklist: PASSING_CHECKLIST,
      }),
      services.moderation.reject(
        services.users.moderator.id,
        revisionId,
        REJECTION,
      ),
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

    expect(services.store.decisionsOf(listingId)).toHaveLength(1);
    const listing = services.store.listings.get(listingId)!;
    const revision = services.store.revisions.get(revisionId)!;
    expect([`${listing.status}/${revision.status}`]).toContain(
      revision.status === 'APPROVED'
        ? 'PUBLISHED/APPROVED'
        : 'REJECTED/REJECTED',
    );
  });

  it('duyệt bản cập nhật: bản cũ chuyển SUPERSEDED, slug giữ nguyên', async () => {
    const services = createRealEstateServices();
    const {
      listingId,
      revisionId: firstRevision,
      slug,
    } = await publishListing(services);
    await services.memberListings.update(services.users.member.id, listingId, {
      priceAmount: 8_000_000_000,
    });
    await services.memberListings.submit(services.users.member.id, listingId);
    const secondRevision = services.store.revisionsOf(listingId)[1].id;

    await services.moderation.approve(
      services.users.moderator.id,
      secondRevision,
      { checklist: PASSING_CHECKLIST },
    );
    expect(services.store.revisions.get(firstRevision)?.status).toBe(
      'SUPERSEDED',
    );
    expect(services.store.listings.get(listingId)).toMatchObject({
      currentApprovedRevisionId: secondRevision,
      slug,
    });
  });
});
