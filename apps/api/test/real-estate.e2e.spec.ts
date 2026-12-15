import { CHECKLIST_ITEMS } from '../src/modules/real-estate/moderation/checklist.js';
import { Argon2PasswordHasher } from '../src/modules/identity/shared/password-hasher.js';
import { createTestApp, type TestApp } from './support/test-app.js';

const PASSWORD = 'correct horse battery staple';
const CHECKLIST = CHECKLIST_ITEMS.map((code) => ({ code, passed: true }));
const PRIVATE_VALUES = [
  '12 Đường Lê Lợi',
  '0900000111',
  'Chủ nhà minh họa',
  'Ghi chú riêng cho nhân viên',
  'Ghi chú nội bộ của kiểm duyệt',
];

describe('Real Estate Core (e2e)', () => {
  let testApp: TestApp;
  let tokens: {
    member: string;
    other: string;
    moderator: string;
    employee: string;
  };
  let catalog: {
    houseId: string;
    landId: string;
    provinceId: string;
    wardId: string;
  };

  beforeAll(async () => {
    testApp = await createTestApp();
    const passwordHash = await new Argon2PasswordHasher().hash(PASSWORD);
    const seed = (email: string, extra: Record<string, unknown> = {}) =>
      testApp.fakes.store.seedUser({ email, passwordHash, ...extra });
    seed('member@example.test', { displayName: 'Thành viên A' });
    seed('other@example.test');
    // Nhân viên không được gán permission kiểm duyệt.
    seed('employee@example.test', {
      roles: ['MEMBER', 'EMPLOYEE'],
      permissions: [],
    });
    seed('moderator@example.test', {
      roles: ['MEMBER', 'EMPLOYEE'],
      permissions: ['real_estate.listings.moderate'],
    });

    const store = testApp.realEstate.store;
    const house = store.seedCategory({
      slug: 'nha-rieng',
      name: 'Nhà riêng',
      allowedTransactionTypes: ['SALE', 'RENT'],
    });
    const land = store.seedCategory({
      slug: 'dat-nen',
      name: 'Đất nền',
      allowedTransactionTypes: ['SALE'],
    });
    const province = store.seedLocation({
      slug: 'ho-chi-minh',
      name: 'TP. Hồ Chí Minh',
      level: 'PROVINCE',
    });
    const ward = store.seedLocation({
      slug: 'phuong-ben-nghe',
      name: 'Phường Bến Nghé',
      level: 'WARD',
      parentId: province.id,
    });
    catalog = {
      houseId: house.id,
      landId: land.id,
      provinceId: province.id,
      wardId: ward.id,
    };

    tokens = {
      member: await login('member@example.test'),
      other: await login('other@example.test'),
      employee: await login('employee@example.test'),
      moderator: await login('moderator@example.test'),
    };
  });

  afterAll(async () => {
    await testApp.app.close();
  });

  async function login(email: string): Promise<string> {
    const response = await call('POST', '/auth/login', {
      body: { email, password: PASSWORD },
    });
    expect(response.status).toBe(200);
    return ((await response.json()) as { accessToken: string }).accessToken;
  }

  function call(
    method: string,
    path: string,
    options: { token?: string; body?: unknown } = {},
  ) {
    return fetch(`${testApp.baseUrl}/api/v1${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
      },
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  }

  const completeInput = (overrides: Record<string, unknown> = {}) => ({
    transactionType: 'SALE',
    categoryId: catalog.houseId,
    locationId: catalog.wardId,
    title: 'Nhà phố 3 tầng gần chợ',
    description: 'Nhà mới sơn sửa, hẻm xe hơi.',
    priceAmount: 8_500_000_000,
    publicAddress: 'Đường Lê Lợi',
    area: 62.5,
    bedrooms: 4,
    legalStatus: 'PINK_BOOK',
    fullAddress: '12 Đường Lê Lợi, Phường Bến Nghé',
    latitude: 10.7731,
    longitude: 106.7004,
    ownerName: 'Chủ nhà minh họa',
    ownerPhone: '0900000111',
    noteForStaff: 'Ghi chú riêng cho nhân viên',
    ...overrides,
  });

  async function createListing(
    overrides: Record<string, unknown> = {},
    token = tokens.member,
  ) {
    const response = await call('POST', '/me/listings', {
      token,
      body: completeInput(overrides),
    });
    expect(response.status).toBe(201);
    const created = (await response.json()) as { id: string };
    // Ảnh được thêm thẳng vào kho ảnh của tin (tải ảnh thật có test riêng), rồi gắn vào bản nháp.
    const mediaIds = testApp.realEstate.media.seed(created.id, 'seed', 3);
    const attached = await call('PATCH', `/me/listings/${created.id}`, {
      token,
      body: { mediaIds },
    });
    expect(attached.status).toBe(200);
    return created;
  }

  async function submitListing(overrides: Record<string, unknown> = {}) {
    const { id } = await createListing(overrides);
    expect(
      (
        await call('POST', `/me/listings/${id}/submit`, {
          token: tokens.member,
        })
      ).status,
    ).toBe(200);
    const revisionId = testApp.realEstate.store.revisionsOf(id).at(-1)!.id;
    return { listingId: id, revisionId };
  }

  async function approve(revisionId: string) {
    const response = await call(
      'POST',
      `/moderation/revisions/${revisionId}/approve`,
      {
        token: tokens.moderator,
        body: {
          checklist: CHECKLIST,
          internalNote: 'Ghi chú nội bộ của kiểm duyệt',
        },
      },
    );
    expect(response.status).toBe(200);
  }

  async function publish(overrides: Record<string, unknown> = {}) {
    const ids = await submitListing(overrides);
    await approve(ids.revisionId);
    return {
      ...ids,
      slug: testApp.realEstate.store.listings.get(ids.listingId)!.slug!,
    };
  }

  describe('public catalog', () => {
    it('danh sách category và location không cần đăng nhập', async () => {
      const categories = await call('GET', '/categories');
      expect(categories.status).toBe(200);
      expect(await categories.json()).toEqual({
        categories: [
          {
            id: catalog.houseId,
            slug: 'nha-rieng',
            name: 'Nhà riêng',
            allowedTransactionTypes: ['SALE', 'RENT'],
            group: 'ban',
            groupLabel: 'Nhà đất bán',
            description: null,
          },
          {
            id: catalog.landId,
            slug: 'dat-nen',
            name: 'Đất nền',
            allowedTransactionTypes: ['SALE'],
            group: 'ban',
            groupLabel: 'Nhà đất bán',
            description: null,
          },
        ],
      });

      const provinces = (await (
        await call('GET', '/locations?level=PROVINCE')
      ).json()) as { locations: { id: string }[] };
      expect(provinces.locations.map((location) => location.id)).toEqual([
        catalog.provinceId,
      ]);
      const wards = (await (
        await call('GET', `/locations?parentId=${catalog.provinceId}`)
      ).json()) as { locations: unknown[] };
      expect(wards.locations).toHaveLength(1);
    });
  });

  describe('member listings', () => {
    it('tạo bản nháp thành công; không gửi được memberId/status từ client', async () => {
      const response = await call('POST', '/me/listings', {
        token: tokens.member,
        body: {
          transactionType: 'SALE',
          categoryId: catalog.houseId,
          locationId: catalog.wardId,
          title: 'Bản nháp',
        },
      });
      expect(response.status).toBe(201);
      expect(await response.json()).toMatchObject({
        status: 'DRAFT',
        workingRevision: { revisionNumber: 1, isEditable: true },
      });

      const injected = await call('POST', '/me/listings', {
        token: tokens.member,
        body: {
          ...completeInput(),
          memberId: 'someone-else',
          status: 'PUBLISHED',
        },
      });
      expect(injected.status).toBe(400);
    });

    it('yêu cầu đăng nhập', async () => {
      expect((await call('GET', '/me/listings')).status).toBe(401);
    });

    it('không đọc hay sửa được tin của người khác (404)', async () => {
      const { id } = await createListing();
      expect(
        (await call('GET', `/me/listings/${id}`, { token: tokens.other }))
          .status,
      ).toBe(404);
      expect(
        (
          await call('PATCH', `/me/listings/${id}`, {
            token: tokens.other,
            body: { title: 'Chiếm quyền' },
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await call('POST', `/me/listings/${id}/submit`, {
            token: tokens.other,
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await call('POST', `/me/listings/${id}/archive`, {
            token: tokens.other,
          })
        ).status,
      ).toBe(404);
    });

    it('không gửi duyệt được bản nháp thiếu dữ liệu (422, nêu tên trường)', async () => {
      const response = await call('POST', '/me/listings', {
        token: tokens.member,
        body: {
          transactionType: 'SALE',
          categoryId: catalog.houseId,
          locationId: catalog.wardId,
          title: 'Thiếu',
        },
      });
      const { id } = (await response.json()) as { id: string };
      const submit = await call('POST', `/me/listings/${id}/submit`, {
        token: tokens.member,
      });
      expect(submit.status).toBe(422);
      expect(await submit.json()).toMatchObject({
        code: 'LISTING_INCOMPLETE',
        details: expect.arrayContaining(['description', 'area']),
      });
    });

    it('gửi duyệt tạo snapshot; sửa revision đang chờ duyệt bị từ chối (409)', async () => {
      const { listingId } = await submitListing();
      const detail = (await (
        await call('GET', `/me/listings/${listingId}`, { token: tokens.member })
      ).json()) as Record<string, unknown>;
      expect(detail).toMatchObject({
        status: 'PENDING_REVIEW',
        workingRevision: { status: 'SUBMITTED', isEditable: false },
      });

      const patch = await call('PATCH', `/me/listings/${listingId}`, {
        token: tokens.member,
        body: { title: 'Sửa lén' },
      });
      expect(patch.status).toBe(409);
      expect(await patch.json()).toMatchObject({ code: 'REVISION_LOCKED' });
    });

    it('chuyển trạng thái không hợp lệ bị từ chối', async () => {
      const { listingId } = await submitListing();
      expect(
        (
          await call('POST', `/me/listings/${listingId}/submit`, {
            token: tokens.member,
          })
        ).status,
      ).toBe(409);
      expect(
        (
          await call('POST', `/me/listings/${listingId}/archive`, {
            token: tokens.member,
          })
        ).status,
      ).toBe(409);
    });
  });

  describe('moderation', () => {
    it('EMPLOYEE không có permission kiểm duyệt bị từ chối 403', async () => {
      const response = await call('GET', '/moderation/revisions', {
        token: tokens.employee,
      });
      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({ code: 'AUTH_FORBIDDEN' });
    });

    it('chỉ người có permission kiểm duyệt mới truy cập được', async () => {
      const { revisionId } = await submitListing();
      expect((await call('GET', '/moderation/revisions')).status).toBe(401);
      const forbidden = await call('GET', '/moderation/revisions', {
        token: tokens.member,
      });
      expect(forbidden.status).toBe(403);
      expect(await forbidden.json()).toMatchObject({ code: 'AUTH_FORBIDDEN' });
      expect(
        (
          await call('POST', `/moderation/revisions/${revisionId}/approve`, {
            token: tokens.member,
            body: { checklist: CHECKLIST },
          })
        ).status,
      ).toBe(403);

      const queue = await call('GET', '/moderation/revisions', {
        token: tokens.moderator,
      });
      expect(queue.status).toBe(200);
      const review = await call('GET', `/moderation/revisions/${revisionId}`, {
        token: tokens.moderator,
      });
      expect(await review.json()).toMatchObject({
        revision: { content: { ownerPhone: '0900000111' } },
      });
    });

    it('duyệt: tin xuất hiện công khai với slug, trạng thái PUBLISHED', async () => {
      const { listingId, slug } = await publish({
        title: 'Căn nhà được duyệt',
      });
      expect(slug).toMatch(/^can-nha-duoc-duyet-[a-z0-9]{8}$/);
      const detail = (await (
        await call('GET', `/me/listings/${listingId}`, { token: tokens.member })
      ).json()) as Record<string, unknown>;
      expect(detail).toMatchObject({ status: 'PUBLISHED', slug });

      const publicDetail = await call('GET', `/listings/${slug}`);
      expect(publicDetail.status).toBe(200);
      expect(await publicDetail.json()).toMatchObject({
        title: 'Căn nhà được duyệt',
        category: { slug: 'nha-rieng' },
      });
    });

    it('từ chối: thành viên thấy feedback nhưng không thấy ghi chú nội bộ', async () => {
      const { listingId, revisionId } = await submitListing();
      const reject = await call(
        'POST',
        `/moderation/revisions/${revisionId}/reject`,
        {
          token: tokens.moderator,
          body: {
            reasonCode: 'CONTACT_INFO_IN_CONTENT',
            memberFeedback: 'Mô tả chứa số điện thoại, vui lòng xóa.',
            internalNote: 'Ghi chú nội bộ của kiểm duyệt',
          },
        },
      );
      expect(reject.status).toBe(200);

      const memberView = await (
        await call('GET', `/me/listings/${listingId}`, { token: tokens.member })
      ).text();
      expect(JSON.parse(memberView)).toMatchObject({
        status: 'REJECTED',
        latestFeedback: {
          decision: 'REJECTED',
          memberFeedback: 'Mô tả chứa số điện thoại, vui lòng xóa.',
        },
      });
      expect(memberView).not.toContain('Ghi chú nội bộ của kiểm duyệt');
      expect(memberView).not.toContain('internalNote');
    });

    it('yêu cầu chỉnh sửa: thành viên sửa, tạo revision mới và gửi lại được', async () => {
      const { listingId, revisionId } = await submitListing();
      await call(
        'POST',
        `/moderation/revisions/${revisionId}/request-changes`,
        {
          token: tokens.moderator,
          body: {
            reasonCode: 'INCOMPLETE_INFORMATION',
            memberFeedback: 'Bổ sung số tầng giúp chúng tôi.',
          },
        },
      );
      const patch = await call('PATCH', `/me/listings/${listingId}`, {
        token: tokens.member,
        body: { floors: 3 },
      });
      expect(patch.status).toBe(200);
      expect(await patch.json()).toMatchObject({
        status: 'CHANGES_REQUESTED',
        workingRevision: { revisionNumber: 2, status: 'DRAFT' },
      });
      expect(
        (
          await call('POST', `/me/listings/${listingId}/submit`, {
            token: tokens.member,
          })
        ).status,
      ).toBe(200);
    });

    it('từ chối/yêu cầu sửa cần lý do và feedback; duyệt cần checklist đầy đủ', async () => {
      const { revisionId } = await submitListing();
      expect(
        (
          await call('POST', `/moderation/revisions/${revisionId}/reject`, {
            token: tokens.moderator,
            body: { reasonCode: 'OTHER' },
          })
        ).status,
      ).toBe(400);
      const incomplete = await call(
        'POST',
        `/moderation/revisions/${revisionId}/approve`,
        {
          token: tokens.moderator,
          body: { checklist: CHECKLIST.slice(1) },
        },
      );
      expect(incomplete.status).toBe(422);
      expect(await incomplete.json()).toMatchObject({
        code: 'MODERATION_CHECKLIST_INCOMPLETE',
      });
    });

    it('hai quyết định đồng thời: một thành công, một bị từ chối 409', async () => {
      const { revisionId } = await submitListing();
      const [first, second] = await Promise.all([
        call('POST', `/moderation/revisions/${revisionId}/approve`, {
          token: tokens.moderator,
          body: { checklist: CHECKLIST },
        }),
        call('POST', `/moderation/revisions/${revisionId}/reject`, {
          token: tokens.moderator,
          body: {
            reasonCode: 'OTHER',
            memberFeedback: 'Không phù hợp với quy định.',
          },
        }),
      ]);
      expect([first.status, second.status].sort((a, b) => a - b)).toEqual([
        200, 409,
      ]);
      expect(testApp.realEstate.store.decisions.size).toBeGreaterThan(0);
      const decisionsForRevision = [
        ...testApp.realEstate.store.decisions.values(),
      ].filter((decision) => decision.revisionId === revisionId);
      expect(decisionsForRevision).toHaveLength(1);
    });
  });

  describe('public listings', () => {
    it('tin chưa duyệt không xuất hiện; dữ liệu riêng của chủ nhà không bao giờ lộ', async () => {
      const { listingId } = await submitListing({ title: 'Tin chưa duyệt' });
      await publish({ title: 'Tin công khai' });

      const listText = await (
        await call('GET', '/listings?pageSize=50')
      ).text();
      expect(listText).not.toContain('Tin chưa duyệt');
      expect(listText).toContain('Tin công khai');
      for (const value of PRIVATE_VALUES) expect(listText).not.toContain(value);
      for (const key of [
        'memberId',
        'propertyId',
        'ownerPhone',
        'fullAddress',
        'internalNote',
        listingId,
      ]) {
        expect(listText).not.toContain(key);
      }
    });

    it('bản đã duyệt cũ vẫn công khai khi bản mới đang chờ duyệt', async () => {
      const { listingId, slug } = await publish({ title: 'Bản đã duyệt' });
      await call('PATCH', `/me/listings/${listingId}`, {
        token: tokens.member,
        body: { title: 'Bản mới đang chờ' },
      });
      expect(
        (
          await call('POST', `/me/listings/${listingId}/submit`, {
            token: tokens.member,
          })
        ).status,
      ).toBe(200);

      const detail = (await (
        await call('GET', `/listings/${slug}`)
      ).json()) as { title: string };
      expect(detail.title).toBe('Bản đã duyệt');
      const memberDetail = (await (
        await call('GET', `/me/listings/${listingId}`, { token: tokens.member })
      ).json()) as Record<string, unknown>;
      expect(memberDetail).toMatchObject({
        status: 'PUBLISHED',
        hasPendingRevision: true,
      });
    });

    it('lọc theo nhóm danh mục bằng slug của website', async () => {
      await publish({ title: 'Tin nhóm bán' });
      const names = async (group: string) =>
        (
          (await (await call('GET', `/listings?group=${group}`)).json()) as {
            items: { title: string; category: { group: string } }[];
          }
        ).items.map((item) => [item.title, item.category.group]);
      const sale = await names('ban');
      expect(sale).toContainEqual(['Tin nhóm bán', 'ban']);
      expect(sale.every(([, group]) => group === 'ban')).toBe(true);
      expect(await names('du-an')).toEqual([]);
    });

    it('pagination và filter có giới hạn: pageSize tối đa 50, tham số lạ và sort ngoài danh sách bị từ chối', async () => {
      expect((await call('GET', '/listings?pageSize=51')).status).toBe(400);
      expect((await call('GET', '/listings?sort=memberId')).status).toBe(400);
      expect((await call('GET', '/listings?group=SALE')).status).toBe(400);
      expect(
        (await call('GET', '/listings?ownerPhone=0900000111')).status,
      ).toBe(400);
      expect(
        (await call('GET', '/listings?minPrice=10&maxPrice=1')).status,
      ).toBe(400);
      expect(
        (
          await call('GET', '/me/listings?pageSize=1000', {
            token: tokens.member,
          })
        ).status,
      ).toBe(400);

      const page = await call(
        'GET',
        `/listings?category=nha-rieng&locationId=${catalog.provinceId}&sort=price_asc&page=1&pageSize=2`,
      );
      expect(page.status).toBe(200);
      expect(await page.json()).toMatchObject({ page: 1, pageSize: 2 });
    });

    it('slug không tồn tại trả 404', async () => {
      const response = await call('GET', '/listings/khong-ton-tai-abc12345');
      expect(response.status).toBe(404);
      expect(await response.json()).toMatchObject({
        code: 'LISTING_NOT_FOUND',
      });
    });
  });
});
