import { Argon2PasswordHasher } from '../src/modules/identity/shared/password-hasher.js';
import { createTestApp, readRefreshCookie, type TestApp } from './support/test-app.js';
import { createTestConfig, TEST_JWT_SECRET } from './test-config.js';

const PASSWORD = 'correct horse battery staple';
const NEW_PASSWORD = 'a completely new passphrase';
const COOKIE = 'real_estate_refresh';

describe('Identity/Auth (e2e)', () => {
  let testApp: TestApp;
  let api: (path: string, init?: RequestInit) => Promise<Response>;

  beforeAll(async () => {
    testApp = await createTestApp();
    api = (path, init = {}) =>
      fetch(`${testApp.baseUrl}/api/v1${path}`, {
        ...init,
        headers: { 'content-type': 'application/json', ...(init.headers as Record<string, string> | undefined) },
      });
  });

  afterAll(async () => {
    await testApp.app.close();
  });

  const post = (path: string, body?: unknown, headers: Record<string, string> = {}) =>
    api(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body), headers });
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

  async function registerAndVerify(email: string) {
    expect((await post('/auth/register', { email, password: PASSWORD, displayName: 'Thành viên' })).status).toBe(202);
    const token = testApp.fakes.email.lastTokenFor('EMAIL_VERIFICATION', email.toLowerCase());
    expect((await post('/auth/verify-email', { token })).status).toBe(204);
  }

  async function login(email: string, password = PASSWORD) {
    const response = await post('/auth/login', { email, password });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { accessToken: string };
    const cookie = readRefreshCookie(response, COOKIE);
    expect(cookie).not.toBeNull();
    return { accessToken: body.accessToken, refreshCookie: cookie!.value };
  }

  describe('register', () => {
    it('trả 202 với nội dung giống nhau dù email đã tồn tại', async () => {
      const first = await post('/auth/register', { email: 'reg@example.test', password: PASSWORD, displayName: 'A' });
      const second = await post('/auth/register', { email: 'REG@example.test', password: PASSWORD, displayName: 'B' });
      expect(first.status).toBe(202);
      expect(second.status).toBe(202);
      const firstBody = await first.text();
      expect(await second.text()).toBe(firstBody);
      expect(firstBody).not.toMatch(/password|hash|token/i);
    });

    it('từ chối field lạ, kể cả role', async () => {
      const response = await post('/auth/register', {
        email: 'role@example.test',
        password: PASSWORD,
        displayName: 'A',
        role: 'ADMIN',
      });
      expect(response.status).toBe(400);
      expect(testApp.fakes.store.users.size).toBeGreaterThanOrEqual(0);
      expect(await testApp.fakes.users.findByNormalizedEmail('role@example.test')).toBeNull();
    });

    it('từ chối mật khẩu ngắn hơn 10 ký tự', async () => {
      const response = await post('/auth/register', { email: 'short@example.test', password: 'short', displayName: 'A' });
      expect(response.status).toBe(400);
    });
  });

  describe('verify email và login', () => {
    it('không đăng nhập được trước khi xác minh email', async () => {
      await post('/auth/register', { email: 'unverified@example.test', password: PASSWORD, displayName: 'A' });
      const response = await post('/auth/login', { email: 'unverified@example.test', password: PASSWORD });
      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({ code: 'AUTH_EMAIL_NOT_VERIFIED' });
    });

    it('token xác minh sai trả 401 AUTH_TOKEN_INVALID', async () => {
      const response = await post('/auth/verify-email', { token: 'x'.repeat(43) });
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ code: 'AUTH_TOKEN_INVALID' });
    });

    it('login trả access token trong JSON và refresh token chỉ trong cookie HttpOnly', async () => {
      await registerAndVerify('login@example.test');
      const response = await post('/auth/login', { email: 'Login@Example.test', password: PASSWORD });
      expect(response.status).toBe(200);

      const body = (await response.json()) as Record<string, unknown>;
      expect(Object.keys(body).sort()).toEqual(['accessToken', 'expiresIn', 'tokenType']);
      expect(body).toMatchObject({ tokenType: 'Bearer', expiresIn: 900 });

      const cookie = readRefreshCookie(response, COOKIE);
      expect(cookie?.header).toMatch(/HttpOnly/i);
      expect(cookie?.header).toMatch(/SameSite=Lax/i);
      expect(cookie?.header).toMatch(/Path=\/api\/v1\/auth/);
      expect(cookie?.header).toMatch(/Max-Age=2592000/);
      expect(cookie?.header).not.toMatch(/Secure/i);
      expect(JSON.stringify(body)).not.toContain(cookie!.value);
    });

    it('sai mật khẩu và email không tồn tại trả cùng một lỗi', async () => {
      await registerAndVerify('same-error@example.test');
      const wrong = await post('/auth/login', { email: 'same-error@example.test', password: 'wrong password!!' });
      const missing = await post('/auth/login', { email: 'missing@example.test', password: PASSWORD });

      expect(wrong.status).toBe(401);
      expect(missing.status).toBe(401);
      const strip = (body: Record<string, unknown>) => ({ ...body, requestId: undefined, timestamp: undefined });
      expect(strip(await wrong.json())).toEqual(strip(await missing.json()));
    });
  });

  describe('me và bảo vệ endpoint', () => {
    it('GET /auth/me trả dữ liệu an toàn', async () => {
      await registerAndVerify('me@example.test');
      const { accessToken } = await login('me@example.test');

      const response = await api('/auth/me', { headers: bearer(accessToken) });
      expect(response.status).toBe(200);
      const body = (await response.json()) as Record<string, unknown>;
      expect(Object.keys(body).sort()).toEqual([
        'createdAt',
        'deletionRequestedAt',
        'demoEmailVerifiedAt',
        'demoIdentityVerifiedAt',
        'displayName',
        'email',
        'emailVerifiedAt',
        'id',
        'phone',
        'phoneVerifiedAt',
        'role',
        'status',
      ]);
      // Không có hash mật khẩu, bộ đếm khóa, permission hay cờ demoRegisteredAt nội bộ.
      expect(body).toMatchObject({ email: 'me@example.test', role: 'MEMBER', displayName: 'Thành viên', status: 'ACTIVE' });
    });

    it('thiếu JWT trả 401; JWT hỏng trả 401', async () => {
      const missing = await api('/auth/me');
      expect(missing.status).toBe(401);
      expect(await missing.json()).toMatchObject({ code: 'AUTH_UNAUTHENTICATED' });

      const invalid = await api('/auth/me', { headers: bearer('not.a.valid.token') });
      expect(invalid.status).toBe(401);
      expect(await invalid.json()).toMatchObject({ code: 'AUTH_TOKEN_INVALID' });
    });

    it('endpoint public (health) không cần JWT', async () => {
      expect((await api('/health/live')).status).toBe(200);
    });

    it('access token của session đã logout không còn dùng được', async () => {
      await registerAndVerify('revoked@example.test');
      const { accessToken, refreshCookie } = await login('revoked@example.test');
      await post('/auth/logout', undefined, { cookie: `${COOKIE}=${refreshCookie}` });

      const response = await api('/auth/me', { headers: bearer(accessToken) });
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ code: 'AUTH_SESSION_REVOKED' });
    });
  });

  describe('refresh và logout', () => {
    it('refresh cấp token mới, thay cookie; dùng lại cookie cũ thu hồi cả family', async () => {
      await registerAndVerify('refresh@example.test');
      const { refreshCookie } = await login('refresh@example.test');

      const refreshed = await post('/auth/refresh', undefined, { cookie: `${COOKIE}=${refreshCookie}` });
      expect(refreshed.status).toBe(200);
      const body = (await refreshed.json()) as Record<string, unknown>;
      expect(Object.keys(body).sort()).toEqual(['accessToken', 'expiresIn', 'tokenType']);
      const nextCookie = readRefreshCookie(refreshed, COOKIE);
      expect(nextCookie?.value).toBeTruthy();
      expect(nextCookie?.value).not.toBe(refreshCookie);

      const reused = await post('/auth/refresh', undefined, { cookie: `${COOKIE}=${refreshCookie}` });
      expect(reused.status).toBe(401);
      expect(await reused.json()).toMatchObject({ code: 'AUTH_SESSION_REVOKED' });

      const afterReuse = await post('/auth/refresh', undefined, { cookie: `${COOKIE}=${nextCookie!.value}` });
      expect(afterReuse.status).toBe(401);
    });

    it('refresh không có cookie trả 401', async () => {
      const response = await post('/auth/refresh');
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ code: 'AUTH_TOKEN_INVALID' });
    });

    it('logout xóa cookie và an toàn khi không có cookie', async () => {
      await registerAndVerify('logout@example.test');
      const { refreshCookie } = await login('logout@example.test');

      const response = await post('/auth/logout', undefined, { cookie: `${COOKIE}=${refreshCookie}` });
      expect(response.status).toBe(204);
      expect(readRefreshCookie(response, COOKIE)?.header).toMatch(/Max-Age=0|Expires=Thu, 01 Jan 1970/);

      expect((await post('/auth/logout')).status).toBe(204);
      expect((await post('/auth/refresh', undefined, { cookie: `${COOKIE}=${refreshCookie}` })).status).toBe(401);
    });

    it('logout-all yêu cầu đăng nhập và thu hồi mọi session', async () => {
      expect((await post('/auth/logout-all')).status).toBe(401);

      await registerAndVerify('logout-all@example.test');
      const first = await login('logout-all@example.test');
      const second = await login('logout-all@example.test');

      expect((await post('/auth/logout-all', undefined, bearer(first.accessToken))).status).toBe(204);
      expect((await post('/auth/refresh', undefined, { cookie: `${COOKIE}=${second.refreshCookie}` })).status).toBe(401);
    });
  });

  describe('sessions', () => {
    it('liệt kê session của chính mình và đánh dấu session hiện tại', async () => {
      await registerAndVerify('sessions@example.test');
      await login('sessions@example.test');
      const current = await login('sessions@example.test');

      const response = await api('/auth/sessions', { headers: bearer(current.accessToken) });
      expect(response.status).toBe(200);
      const { sessions } = (await response.json()) as { sessions: Array<Record<string, unknown>> };
      expect(sessions).toHaveLength(2);
      expect(sessions.filter((session) => session.isCurrent)).toHaveLength(1);
      expect(JSON.stringify(sessions)).not.toMatch(/hash|ipAddress|127\.0\.0\.1/i);
    });

    it('không thu hồi được session của người khác; thu hồi được session của mình', async () => {
      await registerAndVerify('owner-a@example.test');
      await registerAndVerify('owner-b@example.test');
      const a = await login('owner-a@example.test');
      const b = await login('owner-b@example.test');
      const bSessions = (await (await api('/auth/sessions', { headers: bearer(b.accessToken) })).json()) as {
        sessions: Array<{ id: string }>;
      };

      const foreign = await api(`/auth/sessions/${bSessions.sessions[0].id}`, { method: 'DELETE', headers: bearer(a.accessToken) });
      expect(foreign.status).toBe(404);
      expect((await api('/auth/me', { headers: bearer(b.accessToken) })).status).toBe(200);

      const own = await api(`/auth/sessions/${bSessions.sessions[0].id}`, { method: 'DELETE', headers: bearer(b.accessToken) });
      expect(own.status).toBe(204);
    });

    it('sessionId không phải UUID bị từ chối', async () => {
      await registerAndVerify('bad-id@example.test');
      const { accessToken } = await login('bad-id@example.test');
      const response = await api('/auth/sessions/not-a-uuid', { method: 'DELETE', headers: bearer(accessToken) });
      expect(response.status).toBe(400);
    });
  });

  describe('forgot/reset password', () => {
    it('phản hồi giống nhau cho email tồn tại và không tồn tại; reset thu hồi session, mật khẩu cũ hết hiệu lực', async () => {
      await registerAndVerify('reset@example.test');
      const before = await login('reset@example.test');

      const existing = await post('/auth/forgot-password', { email: 'reset@example.test' });
      const missing = await post('/auth/forgot-password', { email: 'ghost@example.test' });
      expect(existing.status).toBe(202);
      expect(missing.status).toBe(202);
      expect(await existing.text()).toBe(await missing.text());

      const token = testApp.fakes.email.lastTokenFor('PASSWORD_RESET', 'reset@example.test');
      expect((await post('/auth/reset-password', { token, password: NEW_PASSWORD })).status).toBe(204);
      expect((await post('/auth/reset-password', { token, password: NEW_PASSWORD })).status).toBe(401);

      expect((await api('/auth/me', { headers: bearer(before.accessToken) })).status).toBe(401);
      expect((await post('/auth/login', { email: 'reset@example.test', password: PASSWORD })).status).toBe(401);
      expect((await post('/auth/login', { email: 'reset@example.test', password: NEW_PASSWORD })).status).toBe(200);
    });

    it('resend-verification luôn trả 202 giống nhau', async () => {
      const a = await post('/auth/resend-verification', { email: 'nobody@example.test' });
      const b = await post('/auth/resend-verification', { email: 'reset@example.test' });
      expect(a.status).toBe(202);
      expect(await a.text()).toBe(await b.text());
    });
  });

  describe('RBAC', () => {
    it('MEMBER bị từ chối 403 ở endpoint quản trị; ADMIN được phép', async () => {
      await registerAndVerify('plain-member@example.test');
      const member = await login('plain-member@example.test');
      const forbidden = await api('/identity/roles', { headers: bearer(member.accessToken) });
      expect(forbidden.status).toBe(403);
      expect(await forbidden.json()).toMatchObject({ code: 'AUTH_FORBIDDEN' });

      testApp.fakes.store.seedUser({
        email: 'admin@example.test',
        passwordHash: await new Argon2PasswordHasher().hash(PASSWORD),
        roles: ['MEMBER', 'ADMIN'],
      });
      const admin = await login('admin@example.test');
      const allowed = await api('/identity/roles', { headers: bearer(admin.accessToken) });
      expect(allowed.status).toBe(200);
      expect(await allowed.json()).toMatchObject({ roles: expect.arrayContaining([expect.objectContaining({ code: 'ADMIN' })]) });
    });
  });

  describe('không rò rỉ thông tin', () => {
    it('lỗi không chứa secret, stack trace hay lỗi nội bộ', async () => {
      const responses = await Promise.all([
        api('/auth/me', { headers: bearer('a.b.c') }),
        post('/auth/login', { email: 'x@example.test', password: PASSWORD }),
        post('/auth/verify-email', { token: 'y'.repeat(43) }),
      ]);
      for (const response of responses) {
        const text = await response.text();
        expect(text).not.toContain(TEST_JWT_SECRET);
        expect(text).not.toMatch(/stack|prisma|SELECT|postgres/i);
      }
    });

    it('audit không chứa mật khẩu, token hay cookie', async () => {
      const serialized = JSON.stringify(testApp.fakes.audit.events);
      expect(serialized).not.toContain(PASSWORD);
      expect(serialized).not.toContain(NEW_PASSWORD);
      for (const email of testApp.fakes.email.sent) {
        if ('token' in email) expect(serialized).not.toContain(email.token);
      }
    });
  });
});

describe('Identity/Auth cookie ở production (e2e)', () => {
  it('cookie refresh có cờ Secure khi NODE_ENV=production', async () => {
    const testApp = await createTestApp({ nodeEnv: 'production' });
    try {
      testApp.fakes.store.seedUser({ email: 'prod@example.test', passwordHash: await new Argon2PasswordHasher().hash(PASSWORD) });
      const response = await fetch(`${testApp.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'prod@example.test', password: PASSWORD }),
      });
      expect(response.status).toBe(200);
      expect(readRefreshCookie(response, COOKIE)?.header).toMatch(/Secure/);
    } finally {
      await testApp.app.close();
    }
  });
});

describe('Rate limiting (e2e)', () => {
  it('chặn request vượt giới hạn với mã AUTH_RATE_LIMITED, không chặn health check', async () => {
    const defaults = createTestConfig().auth;
    // Giới hạn 2 request/phút cho các endpoint nhận thông tin đăng nhập.
    const testApp = await createTestApp({
      auth: { ...defaults, rateLimits: { ...defaults.rateLimits, credentials: { ttlMs: 60_000, limit: 2 } } },
    });
    try {
      const attempt = () =>
        fetch(`${testApp.baseUrl}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email: 'rl@example.test', password: PASSWORD }),
        });
      expect((await attempt()).status).toBe(401);
      expect((await attempt()).status).toBe(401);
      const limited = await attempt();
      expect(limited.status).toBe(429);
      const text = await limited.text();
      expect(JSON.parse(text)).toMatchObject({ statusCode: 429, code: 'AUTH_RATE_LIMITED' });
      expect(text).not.toMatch(/stack|ThrottlerException|127\.0\.0\.1/);

      for (let index = 0; index < 5; index += 1) {
        expect((await fetch(`${testApp.baseUrl}/api/v1/health/live`)).status).toBe(200);
      }
    } finally {
      await testApp.app.close();
    }
  });
});
