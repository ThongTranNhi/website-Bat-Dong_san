import { Argon2PasswordHasher } from '../src/modules/identity/shared/password-hasher.js';
import { createTestApp, readRefreshCookie, type TestApp } from './support/test-app.js';

const PASSWORD = 'Mat khau demo an toan 2026';

/**
 * Business Demo (DEMO_MODE=true): đăng ký không OTP, đăng nhập bằng mật khẩu, xác minh email / CCCD MINH HỌA bắt buộc
 * trước khi đăng tin. Không gửi email / SMS và không đánh dấu email / số đã xác minh thật.
 */
describe('Business Demo mode (e2e)', () => {
  let testApp: TestApp;
  let catalog: { houseId: string; apartmentId: string; wardId: string };

  beforeAll(async () => {
    testApp = await createTestApp({ demoMode: true });
    const store = testApp.realEstate.store;
    const house = store.seedCategory({ slug: 'nha-rieng', name: 'Nhà riêng', allowedTransactionTypes: ['SALE', 'RENT'] });
    const apartment = store.seedCategory({ slug: 'can-ho', name: 'Căn hộ', allowedTransactionTypes: ['SALE', 'RENT'] });
    const province = store.seedLocation({ slug: 'ho-chi-minh', name: 'TP. Hồ Chí Minh', level: 'PROVINCE' });
    const ward = store.seedLocation({ slug: 'phuong-ben-nghe', name: 'Phường Bến Nghé', level: 'WARD', parentId: province.id });
    catalog = { houseId: house.id, apartmentId: apartment.id, wardId: ward.id };
  });

  afterAll(async () => {
    await testApp.app.close();
  });

  function call(method: string, path: string, options: { token?: string; body?: unknown } = {}) {
    return fetch(`${testApp.baseUrl}/api/v1${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  }

  const registration = (email: string, phone: string, overrides: Record<string, unknown> = {}) => ({
    fullName: 'Nguyễn Văn Demo',
    email,
    phone,
    password: PASSWORD,
    confirmPassword: PASSWORD,
    acceptTerms: true,
    ...overrides,
  });

  const listingInput = (overrides: Record<string, unknown> = {}) => ({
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
    ...overrides,
  });

  async function register(email: string, phone: string): Promise<string> {
    const response = await call('POST', '/auth/email/register', { body: registration(email, phone) });
    expect(response.status).toBe(201);
    return ((await response.json()) as { accessToken: string }).accessToken;
  }

  it('GET /auth/options báo chế độ Demo, tắt đăng nhập / khôi phục bằng mã email', async () => {
    const response = await call('GET', '/auth/options');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ demoMode: true, emailCodeSignIn: false });
  });

  it('đăng ký không OTP: 201 + access token + cookie refresh; dùng được ngay; không gửi email / SMS; không xác minh thật', async () => {
    const sentBefore = testApp.fakes.email.sent.length;
    const response = await call('POST', '/auth/email/register', { body: registration('Demo.Member@Example.test ', '0903 111 222') });
    expect(response.status).toBe(201);
    expect(readRefreshCookie(response, testApp.config.auth.cookieName)).toBeTruthy();
    const { accessToken } = (await response.json()) as { accessToken: string };

    const me = await call('GET', '/auth/me', { token: accessToken });
    expect(me.status).toBe(200);
    expect(await me.json()).toMatchObject({
      email: 'Demo.Member@Example.test',
      phone: '0903 111 222',
      role: 'MEMBER',
      status: 'ACTIVE',
      emailVerifiedAt: null,
      phoneVerifiedAt: null,
      demoEmailVerifiedAt: null,
      demoIdentityVerifiedAt: null,
    });
    expect(testApp.fakes.email.sent.length).toBe(sentBefore);
    expect(testApp.fakes.sms.sent).toHaveLength(0);

    // Đăng nhập lại bằng email (chuẩn hóa chữ hoa / khoảng trắng) + mật khẩu.
    const login = await call('POST', '/auth/login', { body: { identifier: ' demo.member@example.test', password: PASSWORD, rememberMe: true } });
    expect(login.status).toBe(200);
    // Số điện thoại chưa xác minh không phải định danh đăng nhập.
    expect((await call('POST', '/auth/login', { body: { identifier: '0903111222', password: PASSWORD } })).status).toBe(401);
    expect((await call('POST', '/auth/login', { body: { identifier: 'demo.member@example.test', password: 'sai mat khau roi' } })).status).toBe(401);
  });

  it('email trùng → 409 field=email; gửi form hai lần đồng thời chỉ tạo một tài khoản', async () => {
    await register('dup@example.test', '0903 111 333');
    const again = await call('POST', '/auth/email/register', { body: registration('DUP@example.test', '0903 111 444') });
    expect(again.status).toBe(409);
    expect(await again.json()).toMatchObject({ code: 'AUTH_ACCOUNT_EXISTS', details: ['field=email'] });
    const samePhone = await call('POST', '/auth/email/register', { body: registration('another@example.test', '0903111333') });
    expect(samePhone.status).toBe(409);
    expect(await samePhone.json()).toMatchObject({ code: 'AUTH_ACCOUNT_EXISTS', details: ['field=phone'] });

    const twice = await Promise.all([1, 2].map(() => call('POST', '/auth/email/register', { body: registration('twice@example.test', '0903 111 555') })));
    expect(twice.map((response) => response.status).sort((a, b) => a - b)).toEqual([201, 409]);
  });

  it('dữ liệu không hợp lệ → 400 (số điện thoại, mật khẩu yếu, xác nhận sai, chưa đồng ý điều khoản, gửi kèm CCCD)', async () => {
    const cases = [
      registration('a@example.test', '12345'),
      registration('a@example.test', '0903 111 666', { password: 'ngan', confirmPassword: 'ngan' }),
      registration('a@example.test', '0903 111 666', { confirmPassword: 'khac hoan toan roi' }),
      registration('a@example.test', '0903 111 666', { acceptTerms: false }),
      registration('a@example.test', '0903 111 666', { cccd: '012345678901' }),
    ];
    for (const body of cases) expect((await call('POST', '/auth/email/register', { body })).status).toBe(400);
  });

  it('đăng tin: chưa xác minh → 403; một bước → vẫn 403; đủ hai bước → tạo và gửi duyệt được; không tự xuất bản', async () => {
    const token = await register('seller@example.test', '0903 222 111');
    expect((await call('POST', '/me/listings', { body: listingInput() })).status).toBe(401);

    const blocked = await call('POST', '/me/listings', { token, body: listingInput() });
    expect(blocked.status).toBe(403);
    expect(await blocked.json()).toMatchObject({ code: 'DEMO_VERIFICATION_REQUIRED', details: ['missing=email', 'missing=identity'] });

    const email = await call('POST', '/me/verification/demo/email', { token });
    expect(email.status).toBe(200);
    const afterEmail = (await email.json()) as Record<string, unknown>;
    expect(afterEmail.demoEmailVerifiedAt).toEqual(expect.any(String));
    // Xác minh minh họa không phải xác minh thật.
    expect(afterEmail.emailVerifiedAt).toBeNull();
    const oneStep = await call('POST', '/me/listings', { token, body: listingInput() });
    expect(oneStep.status).toBe(403);
    expect(await oneStep.json()).toMatchObject({ details: ['missing=identity'] });

    expect((await call('POST', '/me/verification/demo/identity', { token })).status).toBe(200);
    const sale = await call('POST', '/me/listings', { token, body: listingInput() });
    expect(sale.status).toBe(201);
    const rent = await call('POST', '/me/listings', {
      token,
      body: listingInput({ transactionType: 'RENT', categoryId: catalog.apartmentId, title: 'Cho thuê căn hộ 2 phòng ngủ', priceAmount: 15_000_000 }),
    });
    expect(rent.status).toBe(201);

    const { id } = (await sale.json()) as { id: string };
    const mediaIds = testApp.realEstate.media.seed(id, 'seed', 3);
    expect((await call('PATCH', `/me/listings/${id}`, { token, body: { mediaIds } })).status).toBe(200);
    const submitted = await call('POST', `/me/listings/${id}/submit`, { token });
    expect(submitted.status).toBe(200);
    expect(await submitted.json()).toMatchObject({ status: 'PENDING_REVIEW' });
    // Thành viên không có quyền kiểm duyệt.
    const revisionId = testApp.realEstate.store.revisionsOf(id).at(-1)!.id;
    expect((await call('POST', `/moderation/revisions/${revisionId}/approve`, { token, body: {} })).status).toBe(403);
  });

  it('không tự đặt trạng thái xác minh qua PATCH /me/profile; endpoint minh họa không đổi role / định danh', async () => {
    const token = await register('patch@example.test', '0903 333 111');
    const patched = await call('PATCH', '/me/profile', { token, body: { fullName: 'Tên mới', demoEmailVerifiedAt: '2026-01-01T00:00:00.000Z' } });
    expect(patched.status).toBe(400);
    const done = await call('POST', '/me/verification/demo/identity', { token });
    expect(await done.json()).toMatchObject({ role: 'MEMBER', email: 'patch@example.test', emailVerifiedAt: null, phoneVerifiedAt: null });
  });
});

describe('Business Demo mode tắt (e2e)', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await createTestApp({ demoMode: false });
  });

  afterAll(async () => {
    await testApp.app.close();
  });

  it('endpoint xác minh minh họa → 404; đăng ký gửi mã thay vì đăng nhập ngay', async () => {
    const api = (method: string, path: string, body?: unknown, token?: string) =>
      fetch(`${testApp.baseUrl}/api/v1${path}`, {
        method,
        headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    expect(await (await api('GET', '/auth/options')).json()).toMatchObject({ demoMode: false });

    const passwordHash = await new Argon2PasswordHasher().hash(PASSWORD);
    testApp.fakes.store.seedUser({ email: 'real@example.test', passwordHash });
    const login = await api('POST', '/auth/login', { identifier: 'real@example.test', password: PASSWORD });
    const { accessToken } = (await login.json()) as { accessToken: string };
    const demo = await api('POST', '/me/verification/demo/email', undefined, accessToken);
    expect(demo.status).toBe(404);
    expect(await demo.json()).toMatchObject({ code: 'DEMO_MODE_DISABLED' });

    const registered = await api('POST', '/auth/email/register', {
      fullName: 'Người Thật',
      email: 'new@example.test',
      phone: '0903 444 111',
      password: PASSWORD,
      confirmPassword: PASSWORD,
      acceptTerms: true,
    });
    expect(registered.status).toBe(202);
  });

  it('tài khoản tạo trong Demo (email chưa xác minh thật) không đăng nhập bằng email khi DEMO_MODE tắt', async () => {
    const passwordHash = await new Argon2PasswordHasher().hash(PASSWORD);
    testApp.fakes.store.seedUser({
      email: 'from-demo@example.test',
      passwordHash,
      emailVerifiedAt: null,
      demoRegisteredAt: new Date('2026-12-20T00:00:00Z'),
    });
    const response = await fetch(`${testApp.baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ identifier: 'from-demo@example.test', password: PASSWORD }),
    });
    expect(response.status).toBe(401);
  });
});
