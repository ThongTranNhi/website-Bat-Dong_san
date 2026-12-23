import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Argon2PasswordHasher } from '../src/modules/identity/shared/password-hasher.js';
import { createTestApp, type TestApp } from './support/test-app.js';

const PASSWORD = 'Mat khau noi dung an toan 2026';
const LISTING_ID = '6f1d2c1e-0000-4000-8000-000000000001';

/** Bài viết website (quản trị + công khai) và báo cáo tin vi phạm. */
describe('Content & abuse reports API (e2e)', () => {
  let testApp: TestApp;
  let admin: string;
  let member: string;

  beforeAll(async () => {
    testApp = await createTestApp();
    const passwordHash = await new Argon2PasswordHasher().hash(PASSWORD);
    testApp.fakes.store.seedUser({
      email: 'editor@example.test',
      passwordHash,
      roles: ['ADMIN'],
      permissions: ['content.articles.manage', 'platform.abuse_reports.manage'],
    });
    testApp.fakes.store.seedUser({ email: 'member@example.test', passwordHash, roles: ['MEMBER'], permissions: [] });
    admin = await login('editor@example.test');
    member = await login('member@example.test');
    testApp.platform.abuseReports.published.set('can-ho-quan-7-abc12345', LISTING_ID);
  });

  afterAll(async () => {
    await testApp.app.close();
  });

  async function login(email: string): Promise<string> {
    const response = await call('POST', '/auth/login', { body: { email, password: PASSWORD } });
    expect(response.status).toBe(200);
    return ((await response.json()) as { accessToken: string }).accessToken;
  }

  function call(method: string, path: string, options: { token?: string; body?: unknown } = {}) {
    return fetch(`${testApp.baseUrl}/api/v1${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...(options.token ? { authorization: `Bearer ${options.token}` } : {}) },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  }

  const ARTICLE = {
    title: 'Thị trường căn hộ Quận 7 cuối năm',
    summary: 'Tổng quan giá thuê và giá bán.',
    body: 'Nội dung bài viết đủ dài để vượt qua kiểm tra độ dài tối thiểu.',
    category: 'Thị trường',
  };

  it('bài viết: thành viên không quản lý được; ảnh bìa không an toàn bị từ chối', async () => {
    expect((await call('POST', '/admin/articles', { token: member, body: ARTICLE })).status).toBe(403);
    expect((await call('POST', '/admin/articles', { token: admin, body: { ...ARTICLE, coverUrl: 'javascript:alert(1)' } })).status).toBe(400);
    expect((await call('POST', '/admin/articles', { token: admin, body: { ...ARTICLE, coverUrl: '//evil.example/a.jpg' } })).status).toBe(400);
  });

  it('bài viết: nháp không công khai; đăng thì hiện trên website; gỡ thì ẩn lại', async () => {
    const created = await call('POST', '/admin/articles', { token: admin, body: ARTICLE });
    expect(created.status).toBe(201);
    const article = (await created.json()) as { id: string; slug: string; status: string };
    expect(article).toMatchObject({ slug: 'thi-truong-can-ho-quan-7-cuoi-nam', status: 'DRAFT' });
    expect((await call('POST', '/admin/articles', { token: admin, body: ARTICLE })).status).toBe(409);
    expect((await call('GET', `/content/articles/${article.slug}`)).status).toBe(404);

    const published = await call('POST', `/admin/articles/${article.id}/status`, { token: admin, body: { status: 'PUBLISHED' } });
    expect(((await published.json()) as { publishedAt: string | null }).publishedAt).not.toBeNull();
    const list = (await (await call('GET', '/content/articles')).json()) as { items: Record<string, unknown>[]; totalItems: number };
    expect(list.totalItems).toBe(1);
    expect(list.items[0]).not.toHaveProperty('status');
    expect((await call('GET', `/content/articles/${article.slug}`)).status).toBe(200);

    await call('POST', `/admin/articles/${article.id}/status`, { token: admin, body: { status: 'ARCHIVED' } });
    expect((await call('GET', `/content/articles/${article.slug}`)).status).toBe(404);
    expect(testApp.platform.audit.actions()).toEqual(expect.arrayContaining(['ARTICLE_CREATED', 'ARTICLE_PUBLISHED', 'ARTICLE_ARCHIVED']));
  });

  it('báo cáo vi phạm: khách gửi được cho tin công khai; gửi lặp không tạo bản ghi mới', async () => {
    const path = '/listings/can-ho-quan-7-abc12345/reports';
    const first = await call('POST', path, { body: { reason: 'ALREADY_SOLD', detail: 'Chủ nhà nói đã bán' } });
    expect(first.status).toBe(202);
    expect((await call('POST', path, { body: { reason: 'ALREADY_SOLD' } })).status).toBe(202);
    expect(testApp.platform.abuseReports.rows).toHaveLength(1);
    expect((await call('POST', '/listings/khong-ton-tai/reports', { body: { reason: 'SPAM' } })).status).toBe(404);
    // Honeypot: trả lời như thường nhưng không lưu.
    expect((await call('POST', path, { body: { reason: 'SCAM', website: 'http://bot' } })).status).toBe(202);
    expect(testApp.platform.abuseReports.rows).toHaveLength(1);
  });

  it('báo cáo vi phạm: nhân viên có quyền xem và đóng; không đóng lại lần hai', async () => {
    expect((await call('GET', '/admin/abuse-reports', { token: member })).status).toBe(403);
    const list = (await (await call('GET', '/admin/abuse-reports?status=OPEN', { token: admin })).json()) as { items: { id: string }[]; open: number };
    expect(list.open).toBe(1);
    const id = list.items[0]!.id;
    const resolved = await call('POST', `/admin/abuse-reports/${id}/resolve`, { token: admin, body: { status: 'RESOLVED', note: 'Đã ẩn tin' } });
    expect(resolved.status).toBe(200);
    expect((await call('POST', `/admin/abuse-reports/${id}/resolve`, { token: admin, body: { status: 'DISMISSED' } })).status).toBe(409);
    expect(testApp.platform.audit.actions()).toContain('ABUSE_REPORT_RESOLVED');
  });
});
