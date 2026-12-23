import { Argon2PasswordHasher } from '../src/modules/identity/shared/password-hasher.js';
import { createTestApp, type TestApp } from './support/test-app.js';
import { createTestConfig } from './test-config.js';

const PASSWORD = 'correct horse battery staple';

const VALID_LEAD = {
  source: 'VIEWING_REQUEST',
  fullName: 'Nguyễn Văn A',
  phone: '090 123 4567',
  email: 'khach@example.test',
  interest: 'The OpusK — Thủ Thiêm',
  preferredSchedule: 'Thứ Bảy 09:00 — Xem thực tế',
  pagePath: '/index.html?utm_source=test',
  consent: true,
  consentVersion: '2026-12',
};

describe('CRM Leads (e2e)', () => {
  let testApp: TestApp;
  let tokens: { admin: string; employee: string };

  beforeAll(async () => {
    testApp = await createTestApp();
    const passwordHash = await new Argon2PasswordHasher().hash(PASSWORD);
    testApp.fakes.store.seedUser({
      email: 'sales-admin@example.test',
      passwordHash,
      roles: ['MEMBER', 'EMPLOYEE', 'ADMIN'],
      permissions: ['crm.leads.read', 'crm.leads.work'],
    });
    // Nhân viên chưa được gán quyền xem Lead.
    testApp.fakes.store.seedUser({
      email: 'employee@example.test',
      passwordHash,
      roles: ['MEMBER', 'EMPLOYEE'],
      permissions: [],
    });
    tokens = {
      admin: await login('sales-admin@example.test'),
      employee: await login('employee@example.test'),
    };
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

  async function login(email: string): Promise<string> {
    const response = await call('POST', '/auth/login', { body: { email, password: PASSWORD } });
    expect(response.status).toBe(200);
    return ((await response.json()) as { accessToken: string }).accessToken;
  }

  it('khách không cần đăng nhập gửi được yêu cầu; phản hồi không chứa dữ liệu nội bộ', async () => {
    const response = await call('POST', '/leads', { body: VALID_LEAD });
    expect(response.status).toBe(202);
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({ message: expect.any(String) });
    expect(text).not.toMatch(/0901234567|khach@example|contactId|leadId|"id"/);

    expect(testApp.leads.leads).toHaveLength(1);
    expect(testApp.leads.leads[0]).toMatchObject({ source: 'VIEWING_REQUEST', pagePath: '/index.html' });
    expect(testApp.leads.contacts[0]).toMatchObject({ phone: '0901234567' });
  });

  it('gửi lặp và honeypot trả cùng phản hồi 202 nhưng không tạo Lead mới', async () => {
    const before = testApp.leads.leads.length;
    const duplicate = await call('POST', '/leads', { body: VALID_LEAD });
    const bot = await call('POST', '/leads', { body: { ...VALID_LEAD, phone: '0381234567', website: 'spam' } });

    expect(duplicate.status).toBe(202);
    expect(bot.status).toBe(202);
    expect(await duplicate.json()).toEqual(await bot.json());
    expect(testApp.leads.leads).toHaveLength(before);
  });

  it.each([
    ['thiếu consent', { consent: undefined }],
    ['số điện thoại sai', { phone: '12345' }],
    ['field lạ', { status: 'WON' }],
  ])('từ chối %s với 400', async (_label, overrides) => {
    const response = await call('POST', '/leads', { body: { ...VALID_LEAD, ...overrides } });
    expect(response.status).toBe(400);
  });

  it('chỉ nhân viên có quyền CRM xem được danh sách Lead (BR-008)', async () => {
    expect((await call('GET', '/crm/leads')).status).toBe(401);
    expect((await call('GET', '/crm/leads', { token: tokens.employee })).status).toBe(403);

    const response = await call('GET', '/crm/leads?source=VIEWING_REQUEST', { token: tokens.admin });
    expect(response.status).toBe(200);
    const page = (await response.json()) as { items: Array<Record<string, unknown>>; totalItems: number };
    expect(page.totalItems).toBe(1);
    expect(page.items[0]).toMatchObject({
      status: 'NEW',
      interest: 'The OpusK — Thủ Thiêm',
      contact: { fullName: 'Nguyễn Văn A', phone: '0901234567', email: 'khach@example.test' },
    });
  });

  it('giới hạn tần suất gửi form theo IP, không ảnh hưởng route khác', async () => {
    const defaults = createTestConfig().auth;
    const limitedApp = await createTestApp({
      auth: { ...defaults, rateLimits: { ...defaults.rateLimits, publicForm: { ttlMs: 60_000, limit: 2 } } },
    });
    try {
      const submit = (phone: string) =>
        fetch(`${limitedApp.baseUrl}/api/v1/leads`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ...VALID_LEAD, phone }),
        });
      expect((await submit('0901111111')).status).toBe(202);
      expect((await submit('0902222222')).status).toBe(202);
      const limited = await submit('0903333333');
      expect(limited.status).toBe(429);
      expect(await limited.json()).toMatchObject({ statusCode: 429 });
      expect(limitedApp.leads.leads).toHaveLength(2);

      // Throttler của form không chặn đăng nhập.
      const loginAttempt = await fetch(`${limitedApp.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'nobody@example.test', password: PASSWORD }),
      });
      expect(loginAttempt.status).toBe(401);
    } finally {
      await limitedApp.app.close();
    }
  });
});
