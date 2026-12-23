import { createTestApp, readRefreshCookie, type TestApp } from './support/test-app.js';

const PASSWORD = 'correct horse battery staple';
const NEW_PASSWORD = 'mat khau moi that dai 2026';
const COOKIE = 'real_estate_refresh';

describe('Identity/Email OTP (e2e)', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await createTestApp();
  });

  afterAll(async () => {
    await testApp.app.close();
  });

  const request = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
    fetch(`${testApp.baseUrl}/api/v1${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', ...headers },
    });
  const post = (path: string, body?: unknown, headers?: Record<string, string>) => request('POST', path, body, headers);
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const registration = (email: string, phone: string, extra: Record<string, unknown> = {}) => ({
    fullName: 'Nguyễn Thị B',
    email,
    phone,
    password: PASSWORD,
    confirmPassword: PASSWORD,
    acceptTerms: true,
    ...extra,
  });
  const lastCode = (email: string, purpose: 'REGISTER' | 'LOGIN' | 'RESET_PASSWORD' | 'VERIFY_EMAIL') =>
    testApp.fakes.email.lastCodeFor(email, purpose);

  async function registerAndVerify(email: string, phone: string) {
    expect((await post('/auth/email/register', registration(email, phone))).status).toBe(202);
    const verified = await post('/auth/email/verify', { email, code: lastCode(email, 'REGISTER'), password: PASSWORD });
    expect(verified.status).toBe(200);
    return { accessToken: ((await verified.json()) as { accessToken: string }).accessToken, cookie: readRefreshCookie(verified, COOKIE)?.value ?? null };
  }

  it('đăng ký → mã email → xác minh: 202 không chứa mã, rồi 200 kèm access token và cookie refresh', async () => {
    const registered = await post('/auth/email/register', registration('a1@example.test', '0902 000 001'));
    expect(registered.status).toBe(202);
    const body = await registered.text();
    const code = lastCode('a1@example.test', 'REGISTER');
    expect(body).not.toContain(code);
    expect(JSON.parse(body)).toMatchObject({ resendAfterSeconds: 60, expiresInSeconds: 300 });

    const verified = await post('/auth/email/verify', { email: 'A1@Example.test', code, password: PASSWORD });
    expect(verified.status).toBe(200);
    const { accessToken } = (await verified.json()) as { accessToken: string };
    expect(readRefreshCookie(verified, COOKIE)?.header).toMatch(/HttpOnly/);

    const me = await request('GET', '/me/profile', undefined, bearer(accessToken));
    expect(me.status).toBe(200);
    expect(await me.json()).toMatchObject({ email: 'a1@example.test', phone: '0902 000 001', role: 'MEMBER', phoneVerifiedAt: null });
  });

  it('dữ liệu không hợp lệ bị từ chối 400: thiếu email, email sai, số sai, mật khẩu không khớp, không đồng ý, field lạ', async () => {
    const cases = [
      registration('', '0902000010'),
      registration('khong-phai-email', '0902000010'),
      registration('b@example.test', '12345'),
      registration('b@example.test', '0902000010', { confirmPassword: 'khac hoan toan' }),
      registration('b@example.test', '0902000010', { acceptTerms: false }),
      registration('b@example.test', '0902000010', { cccd: '012345678901' }),
      registration('b@example.test', '0902000010', { role: 'ADMIN' }),
    ];
    for (const body of cases) expect((await post('/auth/email/register', body)).status).toBe(400);
  });

  it('email đã xác minh: 409 AUTH_ACCOUNT_EXISTS chỉ rõ trường; số chưa xác minh không chặn chủ thật', async () => {
    await registerAndVerify('dup@example.test', '0902 000 020');
    const response = await post('/auth/email/register', registration('DUP@example.test', '0902000021'));
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ code: 'AUTH_ACCOUNT_EXISTS', details: ['field=email'] });
    // Số liên hệ của tài khoản kia chưa xác minh: không chặn người đăng ký mới (chủ số thật), cũng không bị gỡ khỏi
    // tài khoản kia; tài khoản mới tạo chưa có số.
    const phone = await post('/auth/email/register', registration('moi@example.test', '+84 902 000 020'));
    expect(phone.status).toBe(202);
  });

  it('đăng nhập bằng email + mật khẩu qua /auth/login; body cũ { email } vẫn dùng được; số chưa xác minh thì không', async () => {
    await registerAndVerify('login@example.test', '0902 000 030');
    const byEmail = await post('/auth/login', { identifier: 'login@example.test', password: PASSWORD, rememberMe: true });
    expect(byEmail.status).toBe(200);
    expect(byEmail.headers.get('set-cookie')).toMatch(/Max-Age=/);
    const shortSession = await post('/auth/login', { identifier: 'LOGIN@example.test', password: PASSWORD, rememberMe: false });
    expect(shortSession.status).toBe(200);
    expect(shortSession.headers.get('set-cookie')).not.toMatch(/Max-Age=/);
    // Số liên hệ chưa xác minh không phải định danh đăng nhập: cùng 401 như số không có tài khoản.
    const byUnverifiedPhone = await post('/auth/login', { identifier: '0902000030', password: PASSWORD });
    const byUnknownPhone = await post('/auth/login', { identifier: '0902999999', password: PASSWORD });
    expect(byUnverifiedPhone.status).toBe(401);
    const withoutRequestId = async (response: Response) => {
      const { requestId: _requestId, timestamp: _timestamp, ...rest } = (await response.json()) as Record<string, unknown>;
      return rest;
    };
    expect(await withoutRequestId(byUnverifiedPhone)).toEqual(await withoutRequestId(byUnknownPhone));
    expect((await post('/auth/login', { email: 'login@example.test', password: PASSWORD })).status).toBe(200);
    expect((await post('/auth/login', { identifier: 'login@example.test', email: 'login@example.test', password: PASSWORD })).status).toBe(400);
  });

  it('đăng nhập bằng mã email; mã sai 400 OTP_INVALID; email lạ nhận phản hồi giống hệt', async () => {
    await registerAndVerify('otp@example.test', '0902 000 040');
    testApp.fakes.clock.advanceMinutes(2);
    const known = await post('/auth/email/otp', { email: 'otp@example.test', purpose: 'LOGIN' });
    const unknown = await post('/auth/email/otp', { email: 'nobody@example.test', purpose: 'LOGIN' });
    expect(known.status).toBe(202);
    expect(await known.text()).toBe(await unknown.text());

    const code = lastCode('otp@example.test', 'LOGIN');
    const wrong = await post('/auth/email/login-otp', { email: 'otp@example.test', code: code === '000000' ? '111111' : '000000' });
    expect(wrong.status).toBe(400);
    expect(await wrong.json()).toMatchObject({ code: 'OTP_INVALID' });
    const ok = await post('/auth/email/login-otp', { email: 'otp@example.test', code, rememberMe: true });
    expect(ok.status).toBe(200);
  });

  it('quên mật khẩu: mã email → mật khẩu mới (204), phiên cũ bị thu hồi, refresh cũ không dùng được', async () => {
    const { cookie } = await registerAndVerify('reset@example.test', '0902 000 050');
    expect(cookie).toBeTruthy();
    // Trước khi đặt lại: refresh token cũ vẫn dùng được (và được xoay vòng).
    const refreshed = await post('/auth/refresh', undefined, { cookie: `${COOKIE}=${cookie}` });
    expect(refreshed.status).toBe(200);
    const current = readRefreshCookie(refreshed, COOKIE)?.value;
    testApp.fakes.clock.advanceMinutes(2);
    expect((await post('/auth/email/otp', { email: 'reset@example.test', purpose: 'RESET_PASSWORD' })).status).toBe(202);
    const reset = await post('/auth/email/reset-password', {
      email: 'reset@example.test',
      code: lastCode('reset@example.test', 'RESET_PASSWORD'),
      password: NEW_PASSWORD,
      confirmPassword: NEW_PASSWORD,
    });
    expect(reset.status).toBe(204);
    expect((await post('/auth/refresh', undefined, { cookie: `${COOKIE}=${current}` })).status).toBe(401);
    expect((await post('/auth/login', { identifier: 'reset@example.test', password: NEW_PASSWORD })).status).toBe(200);
    expect(testApp.fakes.email.typesSentTo('reset@example.test')).toContain('PASSWORD_CHANGED');
  });

  it('gửi lại trong 60 giây: 429 OTP_RESEND_TOO_SOON kèm số giây chờ', async () => {
    expect((await post('/auth/email/register', registration('wait@example.test', '0902 000 060'))).status).toBe(202);
    const again = await post('/auth/email/otp', { email: 'wait@example.test', purpose: 'REGISTER' });
    expect(again.status).toBe(429);
    expect(await again.json()).toMatchObject({ code: 'OTP_RESEND_TOO_SOON', details: ['retryAfterSeconds=60'] });
  });

  it('tài khoản cũ thêm email: /me/email/change/otp (mật khẩu) → /me/email/change (mã ở email mới)', async () => {
    const phone = '0902 000 070';
    expect((await post('/auth/phone/register', { fullName: 'Cũ', phone, password: PASSWORD, confirmPassword: PASSWORD, acceptTerms: true })).status).toBe(202);
    const verified = await post('/auth/phone/verify', { phone, code: testApp.fakes.sms.lastCodeFor('+84902000070', 'REGISTER'), password: PASSWORD });
    const { accessToken } = (await verified.json()) as { accessToken: string };

    const wrong = await post('/me/email/change/otp', { email: 'cu@example.test', currentPassword: 'sai mat khau 123' }, bearer(accessToken));
    expect(wrong.status).toBe(400);
    expect(await wrong.json()).toMatchObject({ code: 'AUTH_CURRENT_PASSWORD_INVALID' });
    expect((await post('/me/email/change/otp', { email: 'cu@example.test', currentPassword: PASSWORD }, bearer(accessToken))).status).toBe(202);
    const confirm = await post('/me/email/change', { email: 'cu@example.test', code: lastCode('cu@example.test', 'VERIFY_EMAIL') }, bearer(accessToken));
    expect(confirm.status).toBe(200);
    expect(await confirm.json()).toMatchObject({ email: 'cu@example.test', emailVerifiedAt: expect.any(String) });
    expect((await post('/me/email/otp', undefined, bearer(accessToken))).status).toBe(409);
  });
});
