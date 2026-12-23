import { createTestApp, readRefreshCookie, type TestApp } from './support/test-app.js';

const PASSWORD = 'correct horse battery staple';
const COOKIE = 'real_estate_refresh';

describe('Identity/Phone + Me (e2e)', () => {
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
  const registration = (phone: string, extra: Record<string, unknown> = {}) => ({
    fullName: 'Nguyễn Văn A',
    phone,
    password: PASSWORD,
    confirmPassword: PASSWORD,
    acceptTerms: true,
    ...extra,
  });

  async function registerAndVerify(phone: string, e164: string) {
    expect((await post('/auth/phone/register', registration(phone))).status).toBe(202);
    const code = testApp.fakes.sms.lastCodeFor(e164, 'REGISTER');
    const verified = await post('/auth/phone/verify', { phone, code, password: PASSWORD });
    expect(verified.status).toBe(200);
    return ((await verified.json()) as { accessToken: string }).accessToken;
  }

  describe('đăng ký', () => {
    it('trả 202 với nội dung giống nhau dù số đã đăng ký hay chưa', async () => {
      await registerAndVerify('0901 000 001', '+84901000001');
      testApp.fakes.clock.advanceMinutes(2);
      const existing = await post('/auth/phone/register', registration('0901000001'));
      const fresh = await post('/auth/phone/register', registration('0901000002'));
      expect(existing.status).toBe(202);
      expect(fresh.status).toBe(202);
      expect(await existing.text()).toBe(await fresh.text());
    });

    it('từ chối khi chưa đồng ý điều khoản, mật khẩu xác nhận sai, số không hợp lệ hoặc field lạ', async () => {
      const cases = [
        registration('0901000003', { acceptTerms: false }),
        registration('0901000003', { confirmPassword: 'different password' }),
        registration('0201000003'),
        registration('0901000003', { role: 'ADMIN' }),
        registration('0901000003', { password: 'short', confirmPassword: 'short' }),
      ];
      for (const body of cases) expect((await post('/auth/phone/register', body)).status).toBe(400);
      expect(await testApp.fakes.users.findByNormalizedPhone('+84901000003')).toBeNull();
    });

    it('gửi lại mã quá sớm trả 429 OTP_RESEND_TOO_SOON kèm thời gian chờ', async () => {
      await post('/auth/phone/register', registration('0901000004'));
      const response = await post('/auth/phone/otp', { phone: '0901000004', purpose: 'REGISTER' });
      expect(response.status).toBe(429);
      expect(await response.json()).toMatchObject({ code: 'OTP_RESEND_TOO_SOON', details: [expect.stringMatching(/^retryAfterSeconds=\d+$/)] });
    });

    it('mã sai trả 400 OTP_INVALID', async () => {
      await post('/auth/phone/register', registration('0901000005'));
      const code = testApp.fakes.sms.lastCodeFor('+84901000005', 'REGISTER');
      const wrong = code === '000000' ? '111111' : '000000';
      const response = await post('/auth/phone/verify', { phone: '0901000005', code: wrong, password: PASSWORD });
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ code: 'OTP_INVALID' });
    });

    it('xác minh thiếu mật khẩu trả 400; sai mật khẩu đã đăng ký trả 401 và không kích hoạt', async () => {
      await post('/auth/phone/register', registration('0901000006'));
      const code = testApp.fakes.sms.lastCodeFor('+84901000006', 'REGISTER');
      expect((await post('/auth/phone/verify', { phone: '0901000006', code })).status).toBe(400);
      const wrongPassword = await post('/auth/phone/verify', { phone: '0901000006', code, password: 'mat khau cua nguoi khac 123' });
      expect(wrongPassword.status).toBe(401);
      expect(await wrongPassword.json()).toMatchObject({ code: 'AUTH_INVALID_CREDENTIALS' });
      const login = await post('/auth/phone/login', { phone: '0901000006', password: PASSWORD });
      expect(await login.json()).toMatchObject({ code: 'AUTH_PHONE_NOT_VERIFIED' });
    });
  });

  describe('đăng nhập', () => {
    it('rememberMe=false: cookie phiên (không Max-Age); rememberMe=true: cookie 30 ngày', async () => {
      await registerAndVerify('0901000010', '+84901000010');
      const short = await post('/auth/phone/login', { phone: '0901000010', password: PASSWORD, rememberMe: false });
      expect(short.status).toBe(200);
      const shortCookie = readRefreshCookie(short, COOKIE);
      expect(shortCookie?.header).toMatch(/HttpOnly/i);
      expect(shortCookie?.header).not.toMatch(/Max-Age/i);

      const long = await post('/auth/phone/login', { phone: '0901000010', password: PASSWORD, rememberMe: true });
      expect(readRefreshCookie(long, COOKIE)?.header).toMatch(/Max-Age=2592000/);
      expect(JSON.stringify(await long.json())).not.toMatch(/refresh/i);
    });

    it('sai mật khẩu và số không tồn tại cùng trả 401 AUTH_INVALID_CREDENTIALS', async () => {
      await registerAndVerify('0901000011', '+84901000011');
      const wrong = await post('/auth/phone/login', { phone: '0901000011', password: 'wrong password!!' });
      const unknown = await post('/auth/phone/login', { phone: '0909999999', password: PASSWORD });
      expect(wrong.status).toBe(401);
      expect(unknown.status).toBe(401);
      expect((await wrong.json()).code).toBe((await unknown.json()).code);
    });

    it('đăng nhập bằng OTP', async () => {
      await registerAndVerify('0901000012', '+84901000012');
      testApp.fakes.clock.advanceMinutes(2);
      expect((await post('/auth/phone/otp', { phone: '0901000012', purpose: 'LOGIN' })).status).toBe(202);
      const code = testApp.fakes.sms.lastCodeFor('+84901000012', 'LOGIN');
      const response = await post('/auth/phone/login-otp', { phone: '0901000012', code, rememberMe: true });
      expect(response.status).toBe(200);
      expect(readRefreshCookie(response, COOKIE)).not.toBeNull();
    });

    it('quên mật khẩu bằng OTP rồi đăng nhập bằng mật khẩu mới', async () => {
      await registerAndVerify('0901000013', '+84901000013');
      testApp.fakes.clock.advanceMinutes(2);
      await post('/auth/phone/otp', { phone: '0901000013', purpose: 'RESET_PASSWORD' });
      const code = testApp.fakes.sms.lastCodeFor('+84901000013', 'RESET_PASSWORD');
      const reset = await post('/auth/phone/reset-password', {
        phone: '0901000013',
        code,
        password: 'brand new passphrase',
        confirmPassword: 'brand new passphrase',
      });
      expect(reset.status).toBe(204);
      expect((await post('/auth/phone/login', { phone: '0901000013', password: 'brand new passphrase' })).status).toBe(200);
    });
  });

  describe('/me', () => {
    it('yêu cầu đăng nhập', async () => {
      expect((await request('GET', '/me/profile')).status).toBe(401);
      expect((await request('PATCH', '/me/profile', { fullName: 'X Y' })).status).toBe(401);
    });

    it('xem và cập nhật hồ sơ; đổi mật khẩu; yêu cầu xóa tài khoản', async () => {
      const token = await registerAndVerify('0901000020', '+84901000020');

      const profile = await request('GET', '/me/profile', undefined, bearer(token));
      expect(profile.status).toBe(200);
      expect(await profile.json()).toMatchObject({ phone: '0901 000 020', displayName: 'Nguyễn Văn A' });

      const patched = await request('PATCH', '/me/profile', { fullName: 'Trần Thị B' }, bearer(token));
      expect(patched.status).toBe(200);
      expect(await patched.json()).toMatchObject({ displayName: 'Trần Thị B', email: null });
      // Email mới phải qua mã gửi tới email đó (POST /me/email/change/*).
      const direct = await request('PATCH', '/me/profile', { email: 'b@example.test' }, bearer(token));
      expect(direct.status).toBe(400);
      expect(await direct.json()).toMatchObject({ code: 'PROFILE_EMAIL_CHANGE_NEEDS_CODE' });
      expect((await request('PATCH', '/me/profile', { role: 'ADMIN' }, bearer(token))).status).toBe(400);

      const wrongCurrent = await post(
        '/me/password',
        { currentPassword: 'wrong password!!', password: 'new passphrase 123', confirmPassword: 'new passphrase 123' },
        bearer(token),
      );
      expect(wrongCurrent.status).toBe(400);
      expect(await wrongCurrent.json()).toMatchObject({ code: 'AUTH_CURRENT_PASSWORD_INVALID' });
      const changed = await post(
        '/me/password',
        { currentPassword: PASSWORD, password: 'new passphrase 123', confirmPassword: 'new passphrase 123' },
        bearer(token),
      );
      expect(changed.status).toBe(204);

      const deletion = await post('/me/deletion-request', undefined, bearer(token));
      expect(deletion.status).toBe(200);
      expect((await deletion.json()).deletionRequestedAt).toEqual(expect.any(String));
    });
  });
});

describe('Identity/Phone khi chưa cấu hình SMS (e2e)', () => {
  it('fail closed: 503 OTP_DELIVERY_UNAVAILABLE, không tạo mã', async () => {
    const testApp = await createTestApp({ sms: { provider: 'none' } });
    try {
      const response = await fetch(`${testApp.baseUrl}/api/v1/auth/phone/otp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ phone: '0901000030', purpose: 'LOGIN' }),
      });
      expect(response.status).toBe(503);
      expect(await response.json()).toMatchObject({ code: 'OTP_DELIVERY_UNAVAILABLE' });
      expect(testApp.fakes.store.otpChallenges.size).toBe(0);
    } finally {
      await testApp.app.close();
    }
  });
});
