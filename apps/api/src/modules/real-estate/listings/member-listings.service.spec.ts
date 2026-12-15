import {
  completeListingInput,
  createRealEstateServices,
  PASSING_CHECKLIST,
  publishListing,
  submitCompleteListing,
} from '../../../../test/support/real-estate-services.js';
import { RealEstateError } from '../shared/real-estate-error.js';

async function expectCode(promise: Promise<unknown>, code: string) {
  const error = await promise.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(RealEstateError);
  expect((error as RealEstateError).code).toBe(code);
  return error as RealEstateError;
}

describe('MemberListingsService', () => {
  it('tạo bản nháp: property + listing DRAFT + revision 1 DRAFT, đơn vị giá suy ra từ loại giao dịch', async () => {
    const services = createRealEstateServices();
    const detail = await services.memberListings.create(
      services.users.member.id,
      {
        transactionType: 'RENT',
        categoryId: services.catalog.house.id,
        locationId: services.catalog.ward.id,
        title: 'Cho thuê nhà nguyên căn',
      },
    );

    expect(detail).toMatchObject({
      status: 'DRAFT',
      transactionType: 'RENT',
      hasPendingRevision: false,
      workingRevision: { revisionNumber: 1, status: 'DRAFT', isEditable: true },
      publishedRevision: null,
      latestFeedback: null,
    });
    expect(detail.workingRevision.content).toMatchObject({
      title: 'Cho thuê nhà nguyên căn',
      priceUnit: 'PER_MONTH',
    });
    expect(services.store.properties.size).toBe(1);
  });

  it('từ chối category không hoạt động, location không tồn tại và loại giao dịch không được phép', async () => {
    const services = createRealEstateServices();
    const inactive = services.store.seedCategory({
      slug: 'an',
      isActive: false,
    });
    const base = {
      transactionType: 'SALE' as const,
      categoryId: services.catalog.house.id,
      locationId: services.catalog.ward.id,
    };

    await expectCode(
      services.memberListings.create(services.users.member.id, {
        ...base,
        categoryId: inactive.id,
      }),
      'CATEGORY_NOT_AVAILABLE',
    );
    await expectCode(
      services.memberListings.create(services.users.member.id, {
        ...base,
        locationId: '00000000-0000-4000-8000-000000000000',
      }),
      'LOCATION_NOT_AVAILABLE',
    );
    await expectCode(
      services.memberListings.create(services.users.member.id, {
        ...base,
        transactionType: 'RENT',
        categoryId: services.catalog.land.id,
      }),
      'TRANSACTION_TYPE_NOT_ALLOWED',
    );
  });

  it('thành viên không đọc, sửa, gửi hay lưu trữ được tin của người khác', async () => {
    const services = createRealEstateServices();
    const created = await services.memberListings.create(
      services.users.member.id,
      completeListingInput(services),
    );
    const intruder = services.users.otherMember.id;

    await expectCode(
      services.memberListings.get(intruder, created.id),
      'LISTING_NOT_FOUND',
    );
    await expectCode(
      services.memberListings.update(intruder, created.id, {
        title: 'Chiếm quyền',
      }),
      'LISTING_NOT_FOUND',
    );
    await expectCode(
      services.memberListings.submit(intruder, created.id),
      'LISTING_NOT_FOUND',
    );
    await expectCode(
      services.memberListings.archive(intruder, created.id),
      'LISTING_NOT_FOUND',
    );
    expect(
      (await services.memberListings.list(intruder, { page: 1, pageSize: 20 }))
        .totalItems,
    ).toBe(0);
  });

  it('không gửi duyệt được bản nháp thiếu dữ liệu bắt buộc; lỗi chỉ nêu tên trường', async () => {
    const services = createRealEstateServices();
    const created = await services.memberListings.create(
      services.users.member.id,
      {
        transactionType: 'SALE',
        categoryId: services.catalog.house.id,
        locationId: services.catalog.ward.id,
        title: 'Thiếu dữ liệu',
      },
    );

    const error = await expectCode(
      services.memberListings.submit(services.users.member.id, created.id),
      'LISTING_INCOMPLETE',
    );
    expect(error.getResponse()).toMatchObject({
      details: expect.arrayContaining(['description', 'area', 'ownerPhone']),
    });
    expect(services.store.listings.get(created.id)?.status).toBe('DRAFT');
  });

  it('gửi duyệt đóng băng revision thành snapshot SUBMITTED và không sửa được nữa', async () => {
    const services = createRealEstateServices();
    const { listingId, revisionId } = await submitCompleteListing(services);

    const detail = await services.memberListings.get(
      services.users.member.id,
      listingId,
    );
    expect(detail).toMatchObject({
      status: 'PENDING_REVIEW',
      hasPendingRevision: true,
      workingRevision: {
        revisionNumber: 1,
        status: 'SUBMITTED',
        isEditable: false,
      },
    });
    expect(services.store.revisions.get(revisionId)?.submittedAt).toEqual(
      services.clock.now(),
    );

    await expectCode(
      services.memberListings.update(services.users.member.id, listingId, {
        title: 'Sửa lén',
      }),
      'REVISION_LOCKED',
    );
    expect(services.store.revisions.get(revisionId)?.title).toBe(
      'Nhà phố 3 tầng gần chợ Bến Thành',
    );
    await expectCode(
      services.memberListings.submit(services.users.member.id, listingId),
      'LISTING_INVALID_STATE',
    );
  });

  it('sau khi bị yêu cầu chỉnh sửa: sửa tạo revision mới, thấy feedback (không có ghi chú nội bộ), gửi lại được', async () => {
    const services = createRealEstateServices();
    const { listingId, revisionId } = await submitCompleteListing(services);
    await services.moderation.requestChanges(
      services.users.moderator.id,
      revisionId,
      {
        checklist: PASSING_CHECKLIST.slice(1),
        reasonCode: 'INCOMPLETE_INFORMATION',
        memberFeedback: 'Vui lòng bổ sung số tầng.',
        internalNote: 'Nghi ngờ giá thấp bất thường',
      },
    );

    const afterDecision = await services.memberListings.get(
      services.users.member.id,
      listingId,
    );
    expect(afterDecision.status).toBe('CHANGES_REQUESTED');
    expect(afterDecision.latestFeedback).toEqual({
      revisionNumber: 1,
      decision: 'CHANGES_REQUESTED',
      reasonCode: 'INCOMPLETE_INFORMATION',
      memberFeedback: 'Vui lòng bổ sung số tầng.',
      decidedAt: services.clock.now().toISOString(),
    });
    expect(JSON.stringify(afterDecision)).not.toContain('Nghi ngờ giá thấp');

    const edited = await services.memberListings.update(
      services.users.member.id,
      listingId,
      { floors: 3 },
    );
    expect(edited.workingRevision).toMatchObject({
      revisionNumber: 2,
      status: 'DRAFT',
      isEditable: true,
    });
    expect(edited.workingRevision.content.floors).toBe(3);
    expect(services.store.revisions.get(revisionId)?.floors).toBeNull();

    const resubmitted = await services.memberListings.submit(
      services.users.member.id,
      listingId,
    );
    expect(resubmitted).toMatchObject({
      status: 'PENDING_REVIEW',
      workingRevision: { revisionNumber: 2, status: 'SUBMITTED' },
    });
  });

  it('lưu trữ được tin không có revision chờ duyệt; trạng thái không hợp lệ bị từ chối', async () => {
    const services = createRealEstateServices();
    const { listingId } = await submitCompleteListing(services);
    await expectCode(
      services.memberListings.archive(services.users.member.id, listingId),
      'LISTING_INVALID_STATE',
    );

    const draft = await services.memberListings.create(
      services.users.member.id,
      completeListingInput(services),
    );
    const archived = await services.memberListings.archive(
      services.users.member.id,
      draft.id,
    );
    expect(archived.status).toBe('ARCHIVED');
    await expectCode(
      services.memberListings.archive(services.users.member.id, draft.id),
      'LISTING_INVALID_STATE',
    );
    await expectCode(
      services.memberListings.update(services.users.member.id, draft.id, {
        title: 'x',
      }),
      'LISTING_INVALID_STATE',
    );
  });

  it('danh sách tin của tôi có phân trang và lọc theo trạng thái', async () => {
    const services = createRealEstateServices();
    for (let index = 0; index < 3; index += 1) {
      await services.memberListings.create(
        services.users.member.id,
        completeListingInput(services, { title: `Tin ${index}` }),
      );
    }
    await submitCompleteListing(services);

    const firstPage = await services.memberListings.list(
      services.users.member.id,
      { page: 1, pageSize: 2 },
    );
    expect(firstPage).toMatchObject({
      page: 1,
      pageSize: 2,
      totalItems: 4,
      totalPages: 2,
    });
    expect(firstPage.items).toHaveLength(2);

    const pending = await services.memberListings.list(
      services.users.member.id,
      { status: 'PENDING_REVIEW', page: 1, pageSize: 20 },
    );
    expect(pending.items.map((item) => item.status)).toEqual([
      'PENDING_REVIEW',
    ]);
  });

  describe('ẩn/hiện, hết hạn và gia hạn', () => {
    it('duyệt đặt hạn 30 ngày và ghim bản đồ gần đúng; tin quá hạn hiện EXPIRED và rời trang công khai', async () => {
      const services = createRealEstateServices();
      const memberId = services.users.member.id;
      const { listingId, slug } = await publishListing(services);

      const detail = await services.memberListings.get(memberId, listingId);
      expect(detail.status).toBe('PUBLISHED');
      expect(detail.expiresAt).toBe('2026-12-28T00:00:00.000Z');
      expect(detail.actions).toMatchObject({ canHide: true, canRenew: false });
      const pin = (await services.publicListings.getBySlug(slug)).map!;
      expect(pin).not.toEqual({ lat: 10.7731, lng: 106.7004 });
      expect(Math.abs(pin.lat - 10.7731)).toBeLessThan(0.004);

      services.clock.advanceDays(30);
      expect((await services.memberListings.get(memberId, listingId)).status).toBe('EXPIRED');
      await expectCode(services.publicListings.getBySlug(slug), 'LISTING_NOT_FOUND');
      const expired = await services.memberListings.list(memberId, {
        status: 'EXPIRED',
        page: 1,
        pageSize: 20,
      });
      expect(expired.items.map((item) => item.id)).toEqual([listingId]);
      expect(expired.items[0].coverUrl).toContain('-thumb.webp');
      expect(
        (await services.memberListings.list(memberId, { status: 'PUBLISHED', page: 1, pageSize: 20 }))
          .totalItems,
      ).toBe(0);

      const renewed = await services.memberListings.renew(memberId, listingId);
      expect(renewed.status).toBe('PUBLISHED');
      expect(renewed.expiresAt).toBe('2027-01-27T00:00:00.000Z');
      await expect(services.publicListings.getBySlug(slug)).resolves.toBeDefined();
      await expectCode(services.memberListings.renew(memberId, listingId), 'RENEW_NOT_ALLOWED');
    });

    it('ẩn rồi hiện lại không cần duyệt; tin ẩn không công khai và giữ HIDDEN khi bản mới được duyệt', async () => {
      const services = createRealEstateServices();
      const memberId = services.users.member.id;
      const { listingId, slug } = await publishListing(services);

      expect((await services.memberListings.hide(memberId, listingId)).status).toBe('HIDDEN');
      await expectCode(services.publicListings.getBySlug(slug), 'LISTING_NOT_FOUND');
      await expectCode(services.memberListings.hide(memberId, listingId), 'LISTING_INVALID_STATE');

      await services.memberListings.update(memberId, listingId, { title: 'Tiêu đề cập nhật khi đang ẩn' });
      const submitted = await services.memberListings.submit(memberId, listingId);
      expect(submitted.status).toBe('HIDDEN');
      const revisionId = services.store.revisionsOf(listingId).at(-1)!.id;
      await services.moderation.approve(services.users.moderator.id, revisionId, {
        checklist: PASSING_CHECKLIST,
      });
      expect((await services.memberListings.get(memberId, listingId)).status).toBe('HIDDEN');

      expect((await services.memberListings.unhide(memberId, listingId)).status).toBe('PUBLISHED');
      expect((await services.publicListings.getBySlug(slug)).title).toBe('Tiêu đề cập nhật khi đang ẩn');
      await expectCode(
        services.memberListings.hide(services.users.otherMember.id, listingId),
        'LISTING_NOT_FOUND',
      );
    });

    it('bản nháp chưa duyệt không ẩn hay gia hạn được; gửi duyệt cần vị trí và ít nhất 3 ảnh', async () => {
      const services = createRealEstateServices();
      const memberId = services.users.member.id;
      const created = await services.memberListings.create(
        memberId,
        completeListingInput(services, { latitude: null }),
      );
      await expectCode(services.memberListings.hide(memberId, created.id), 'LISTING_INVALID_STATE');
      await expectCode(services.memberListings.renew(memberId, created.id), 'RENEW_NOT_ALLOWED');
      const error = await expectCode(
        services.memberListings.submit(memberId, created.id),
        'LISTING_INCOMPLETE',
      );
      expect(error.getResponse()).toMatchObject({ details: ['location', 'photos'] });
    });
  });
});
