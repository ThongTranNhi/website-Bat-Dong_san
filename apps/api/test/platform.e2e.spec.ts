import { Argon2PasswordHasher } from '../src/modules/identity/shared/password-hasher.js';
import { createTestApp, type TestApp } from './support/test-app.js';

const PASSWORD = 'Mat khau nen tang an toan 2026';
const ADMIN_PERMS = ['platform.notifications.send', 'platform.settings.manage', 'platform.audit_logs.read', 'identity.users.read'];

/** Thông báo trong ứng dụng, cài đặt vận hành, nhật ký kiểm toán. */
describe('Platform API (e2e)', () => {
  let testApp: TestApp;
  let tokens: { admin: string; member: string; member2: string };
  let ids: { admin: string; member: string; member2: string; staff: string };

  beforeAll(async () => {
    testApp = await createTestApp();
    const passwordHash = await new Argon2PasswordHasher().hash(PASSWORD);
    const seed = (email: string, extra: Record<string, unknown>) => testApp.fakes.store.seedUser({ email, passwordHash, ...extra });
    const admin = seed('admin@example.test', { roles: ['ADMIN'], permissions: ADMIN_PERMS });
    const member = seed('member@example.test', { roles: ['MEMBER'], permissions: [] });
    const member2 = seed('member2@example.test', { roles: ['MEMBER'], permissions: [] });
    const staff = seed('staff@example.test', { roles: ['EMPLOYEE'], permissions: [] });
    seed('suspended@example.test', { roles: ['MEMBER'], permissions: [], status: 'SUSPENDED' });
    ids = { admin: admin.id, member: member.id, member2: member2.id, staff: staff.id };
    tokens = {
      admin: await login('admin@example.test'),
      member: await login('member@example.test'),
      member2: await login('member2@example.test'),
    };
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

  describe('thông báo', () => {
    it('chỉ người có quyền mới gửi được; link phải là đường dẫn nội bộ', async () => {
      const body = { audience: 'ALL_MEMBERS', title: 'Bảo trì hệ thống' };
      expect((await call('POST', '/admin/notifications', { token: tokens.member, body })).status).toBe(403);
      expect((await call('POST', '/admin/notifications', { token: tokens.admin, body: { ...body, link: 'https://evil.example' } })).status).toBe(400);
      expect((await call('POST', '/admin/notifications', { token: tokens.admin, body: { ...body, link: '//evil.example' } })).status).toBe(400);
    });

    it('gửi cho mọi thành viên đang hoạt động (không gửi tài khoản bị khóa, không gửi nhân viên)', async () => {
      const response = await call('POST', '/admin/notifications', {
        token: tokens.admin,
        body: { audience: 'ALL_MEMBERS', title: 'Chào mừng tới Asteria', body: 'Nội dung', link: '/tai-khoan' },
      });
      expect(response.status).toBe(201);
      expect(((await response.json()) as { sent: number }).sent).toBe(2);
      expect(testApp.platform.notifier.forUser(ids.staff)).toHaveLength(0);
      expect(testApp.platform.audit.actions()).toContain('NOTIFICATION_SENT');
    });

    it('thành viên chỉ đọc thông báo của mình và đánh dấu đã đọc', async () => {
      const list = (await (await call('GET', '/me/notifications', { token: tokens.member })).json()) as { items: { id: string }[]; unread: number };
      expect(list.unread).toBe(1);
      // Đánh dấu id của người khác không có tác dụng.
      const other = (await (await call('GET', '/me/notifications', { token: tokens.member2 })).json()) as { items: { id: string }[] };
      const foreign = await call('POST', '/me/notifications/read', { token: tokens.member, body: { id: other.items[0]?.id } });
      expect(((await foreign.json()) as { updated: number }).updated).toBe(0);
      const own = await call('POST', '/me/notifications/read', { token: tokens.member, body: {} });
      expect(((await own.json()) as { updated: number }).updated).toBe(1);
      const after = (await (await call('GET', '/me/notifications', { token: tokens.member })).json()) as { unread: number };
      expect(after.unread).toBe(0);
    });

    it('gửi cho danh sách tài khoản; danh sách không hợp lệ bị từ chối', async () => {
      const ok = await call('POST', '/admin/notifications', { token: tokens.admin, body: { audience: 'USERS', userIds: [ids.member2], title: 'Tin của bạn đã được duyệt' } });
      expect(ok.status).toBe(201);
      const none = await call('POST', '/admin/notifications', {
        token: tokens.admin,
        body: { audience: 'USERS', userIds: ['00000000-0000-4000-8000-000000000000'], title: 'Không ai nhận' },
      });
      expect(none.status).toBe(422);
      const sent = (await (await call('GET', '/admin/notifications', { token: tokens.admin })).json()) as { totalItems: number };
      expect(sent.totalItems).toBe(3);
    });
  });

  describe('cài đặt', () => {
    it('thông tin công khai không cần đăng nhập, chỉ gồm khóa public', async () => {
      const response = await call('GET', '/settings/public');
      expect(response.status).toBe(200);
      const body = (await response.json()) as Record<string, unknown>;
      expect(body['company.hotline']).toBe('028 7302 3456');
      expect(Object.keys(body).some((key) => key.startsWith('crm.'))).toBe(false);
    });

    it('kiểm tra kiểu, từ chối khóa lạ, ghi audit, về mặc định', async () => {
      expect((await call('PUT', '/admin/settings/crm.lead_sla_hours', { token: tokens.member, body: { value: 4 } })).status).toBe(403);
      expect((await call('PUT', '/admin/settings/crm.lead_sla_hours', { token: tokens.admin, body: { value: 'nhanh' } })).status).toBe(400);
      expect((await call('PUT', '/admin/settings/company.unknown', { token: tokens.admin, body: { value: 'x' } })).status).toBe(400);
      const updated = await call('PUT', '/admin/settings/company.email', { token: tokens.admin, body: { value: 'lienhe@asteria.example' } });
      expect(updated.status).toBe(200);
      expect(((await (await call('GET', '/settings/public')).json()) as Record<string, unknown>)['company.email']).toBe('lienhe@asteria.example');
      expect(testApp.platform.audit.actions()).toContain('SETTING_UPDATED');
      // Audit không chứa giá trị (có thể là thông tin liên hệ).
      expect(JSON.stringify(testApp.platform.audit.entries)).not.toContain('lienhe@asteria.example');
      await call('DELETE', '/admin/settings/company.email', { token: tokens.admin });
      expect(((await (await call('GET', '/settings/public')).json()) as Record<string, unknown>)['company.email']).toBeNull();
    });
  });

  describe('nhật ký kiểm toán', () => {
    it('chỉ người có quyền xem; lọc theo hành động', async () => {
      expect((await call('GET', '/admin/audit-logs', { token: tokens.member })).status).toBe(403);
      const response = await call('GET', '/admin/audit-logs?action=SETTING_UPDATED', { token: tokens.admin });
      expect(response.status).toBe(200);
      const page = (await response.json()) as { items: { action: string; actor: { id: string } }[] };
      expect(page.items.length).toBeGreaterThan(0);
      expect(page.items.every((item) => item.action === 'SETTING_UPDATED' && item.actor.id === ids.admin)).toBe(true);
      expect((await call('GET', '/admin/audit-logs?action=bad action', { token: tokens.admin })).status).toBe(400);
    });
  });
});
