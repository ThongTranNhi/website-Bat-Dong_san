import sharp from 'sharp';
import { Argon2PasswordHasher } from '../src/modules/identity/shared/password-hasher.js';
import { CHECKLIST_ITEMS } from '../src/modules/real-estate/moderation/checklist.js';
import { createTestApp, type TestApp } from './support/test-app.js';

const PASSWORD = 'correct horse battery staple';
const CHECKLIST = CHECKLIST_ITEMS.map((code) => ({ code, passed: true }));

describe('Ảnh tin đăng, vị trí và geocoding (e2e)', () => {
  let testApp: TestApp;
  let member: string;
  let moderator: string;
  let catalog: { houseId: string; wardId: string };

  beforeAll(async () => {
    testApp = await createTestApp();
    const passwordHash = await new Argon2PasswordHasher().hash(PASSWORD);
    testApp.fakes.store.seedUser({ email: 'member@example.test', passwordHash });
    testApp.fakes.store.seedUser({
      email: 'moderator@example.test',
      passwordHash,
      roles: ['MEMBER', 'EMPLOYEE'],
      permissions: ['real_estate.listings.moderate'],
    });
    const store = testApp.realEstate.store;
    const province = store.seedLocation({ slug: 'ho-chi-minh', level: 'PROVINCE' });
    catalog = {
      houseId: store.seedCategory({ slug: 'nha-rieng' }).id,
      wardId: store.seedLocation({ slug: 'ben-nghe', level: 'WARD', parentId: province.id }).id,
    };
    member = await login('member@example.test');
    moderator = await login('moderator@example.test');
  });

  afterAll(() => testApp.app.close());

  async function login(email: string) {
    const response = await call('POST', '/auth/login', { body: { email, password: PASSWORD } });
    return ((await response.json()) as { accessToken: string }).accessToken;
  }

  function call(
    method: string,
    path: string,
    options: { token?: string; body?: unknown; form?: FormData } = {},
  ) {
    return fetch(`${testApp.baseUrl}/api/v1${path}`, {
      method,
      redirect: 'manual',
      headers: {
        ...(options.form ? {} : { 'content-type': 'application/json' }),
        ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
      },
      body: options.form ?? (options.body === undefined ? undefined : JSON.stringify(options.body)),
    });
  }

  async function jpegForm(seed: number, width = 1200, height = 900) {
    const image = await sharp({
      create: { width, height, channels: 3, background: { r: seed * 40, g: 90, b: 140 } },
    })
      .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '10/1 46/1 23/1' } })
      .jpeg()
      .toBuffer();
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(image)], { type: 'image/jpeg' }), `photo-${seed}.jpg`);
    return form;
  }

  it('đăng tin đủ 5 bước qua API: tải ảnh, sắp thứ tự, vị trí gần đúng, gửi duyệt, công khai', async () => {
    const created = await call('POST', '/me/listings', {
      token: member,
      body: { transactionType: 'SALE', categoryId: catalog.houseId, locationId: catalog.wardId },
    });
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: string };

    const uploaded: string[] = [];
    for (const seed of [1, 2, 3]) {
      const response = await call('POST', `/me/listings/${id}/media`, { token: member, form: await jpegForm(seed) });
      expect(response.status).toBe(201);
      const media = (await response.json()) as { id: string; url: string; width: number };
      expect(media.url).toMatch(/^https:\/\/storage\.test\//);
      uploaded.push(media.id);
    }
    // Tệp lưu trong kho là WebP, không còn EXIF/GPS.
    const stored = [...testApp.realEstate.mediaStorage.files.values()][0];
    expect(stored.contentType).toBe('image/webp');
    expect((await sharp(stored.body).metadata()).exif).toBeUndefined();

    const ordered = [uploaded[2], uploaded[0], uploaded[1]];
    const patched = await call('PATCH', `/me/listings/${id}`, {
      token: member,
      body: {
        title: 'Nhà phố có ảnh thật',
        description: 'Mô tả',
        priceAmount: 5_000_000_000,
        area: 60,
        legalStatus: 'PINK_BOOK',
        publicAddress: 'Đường Lê Lợi',
        fullAddress: '12 Đường Lê Lợi',
        latitude: 10.7731,
        longitude: 106.7004,
        ownerName: 'Chủ nhà',
        ownerPhone: '0900000111',
        mediaIds: ordered,
      },
    });
    expect(patched.status).toBe(200);
    const detail = (await patched.json()) as {
      workingRevision: { content: { mediaIds: string[]; locationVisibility: string } };
      media: unknown[];
    };
    expect(detail.workingRevision.content).toMatchObject({ mediaIds: ordered, locationVisibility: 'APPROXIMATE' });
    expect(detail.media).toHaveLength(3);

    expect((await call('POST', `/me/listings/${id}/submit`, { token: member })).status).toBe(200);
    const revisionId = testApp.realEstate.store.revisionsOf(id).at(-1)!.id;
    const review = await call('GET', `/moderation/revisions/${revisionId}`, { token: moderator });
    expect(((await review.json()) as { media: unknown[] }).media).toHaveLength(3);
    const approved = await call('POST', `/moderation/revisions/${revisionId}/approve`, {
      token: moderator,
      body: { checklist: CHECKLIST },
    });
    expect(approved.status).toBe(200);

    const slug = testApp.realEstate.store.listings.get(id)!.slug!;
    const publicDetail = (await (await call('GET', `/listings/${slug}`)).json()) as {
      photoUrls: string[];
      map: { lat: number; lng: number };
    };
    expect(publicDetail.photoUrls).toEqual(ordered.map((mediaId) => `/api/v1/media/${mediaId}`));
    expect(publicDetail.map).not.toEqual({ lat: 10.7731, lng: 106.7004 });
    expect(JSON.stringify(publicDetail)).not.toMatch(/0900000111|12 Đường Lê Lợi|Chủ nhà|10\.7731/);

    const redirect = await call('GET', `/media/${ordered[0]}?size=thumb`);
    expect(redirect.status).toBe(302);
    expect(redirect.headers.get('location')).toMatch(/-thumb\.webp\?ttl=3600$/);

    // Ảnh đang dùng ở bản công khai không xóa được.
    expect((await call('DELETE', `/me/listings/${id}/media/${ordered[0]}`, { token: member })).status).toBe(409);

    // Ẩn tin: ảnh không còn công khai.
    expect((await call('POST', `/me/listings/${id}/hide`, { token: member })).status).toBe(200);
    expect((await call('GET', `/media/${ordered[0]}`)).status).toBe(404);
  });

  it('từ chối tệp không phải ảnh, ảnh quá nhỏ, chưa đăng nhập; ảnh chưa duyệt không công khai', async () => {
    const created = await call('POST', '/me/listings', {
      token: member,
      body: { transactionType: 'SALE', categoryId: catalog.houseId, locationId: catalog.wardId },
    });
    const { id } = (await created.json()) as { id: string };

    const text = new FormData();
    text.append('file', new Blob(['hello'], { type: 'image/jpeg' }), 'fake.jpg');
    const notImage = await call('POST', `/me/listings/${id}/media`, { token: member, form: text });
    expect(notImage.status).toBe(415);
    expect(((await notImage.json()) as { code: string }).code).toBe('MEDIA_UNSUPPORTED');

    const small = await call('POST', `/me/listings/${id}/media`, { token: member, form: await jpegForm(4, 300, 200) });
    expect(small.status).toBe(422);
    expect((await call('POST', `/me/listings/${id}/media`, { form: await jpegForm(5) })).status).toBe(401);
    expect((await call('POST', `/me/listings/${id}/media`, { token: member, form: new FormData() })).status).toBe(400);

    const ok = await call('POST', `/me/listings/${id}/media`, { token: member, form: await jpegForm(6) });
    const { id: mediaId } = (await ok.json()) as { id: string };
    expect((await call('GET', `/media/${mediaId}`)).status).toBe(404);
    expect((await call('DELETE', `/me/listings/${id}/media/${mediaId}`, { token: member })).status).toBe(204);
  });

  it('geocoding chỉ cho thành viên đăng nhập; kiểm tra tham số', async () => {
    expect((await call('GET', '/geocoding/search?q=Ben%20Thanh')).status).toBe(401);
    const search = await call('GET', '/geocoding/search?q=Ch%E1%BB%A3%20B%E1%BA%BFn%20Th%C3%A0nh', { token: member });
    expect(search.status).toBe(200);
    expect(((await search.json()) as unknown[])[0]).toMatchObject({ lat: 10.7725, lng: 106.698 });
    expect((await call('GET', '/geocoding/search?q=a', { token: member })).status).toBe(400);
    const reverse = await call('GET', '/geocoding/reverse?lat=10.77&lng=106.7', { token: member });
    expect(((await reverse.json()) as { result: { label: string } }).result.label).toContain('Bến Thành');
    expect((await call('GET', '/geocoding/reverse?lat=91&lng=0', { token: member })).status).toBe(400);
  });

  it('route ảnh local không phục vụ gì khi kho ảnh không phải local', async () => {
    const token = `${'a'.repeat(20)}.9999999999.${'b'.repeat(43)}`;
    expect((await call('GET', `/media/local/${token}`)).status).toBe(404);
  });
});
