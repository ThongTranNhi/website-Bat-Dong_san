import { Argon2PasswordHasher } from '../src/modules/identity/shared/password-hasher.js';
import { createTestApp, type TestApp } from './support/test-app.js';

const PASSWORD = 'Mat khau quan tri an toan 2026';

/** API cho Admin Dashboard: tổng quan, bảng tin, quản lý tài khoản (khóa / mở khóa có audit). */
describe('Admin API (e2e)', () => {
  let testApp: TestApp;
  let tokens: { member: string; employee: string; admin: string; superAdmin: string };
  let ids: { member: string; other: string; admin: string; secondAdmin: string };
  let catalog: { houseId: string; wardId: string };

  const ADMIN_PERMISSIONS = [
    'identity.users.read',
    'identity.users.manage',
    'real_estate.listings.moderate',
    'crm.leads.read',
  ];

  beforeAll(async () => {
    testApp = await createTestApp();
    const passwordHash = await new Argon2PasswordHasher().hash(PASSWORD);
    const seed = (email: string, extra: Record<string, unknown> = {}) =>
      testApp.fakes.store.seedUser({ email, passwordHash, ...extra });
    const member = seed('member@example.test', { displayName: 'Nguyễn Thành Viên', phone: '0901234567', normalizedPhone: '+84901234567' });
    const other = seed('other@example.test', { displayName: 'Trần Khác' });
    seed('employee@example.test', { roles: ['MEMBER', 'EMPLOYEE'], permissions: [] });
    const admin = seed('admin@example.test', { roles: ['ADMIN'], permissions: ADMIN_PERMISSIONS });
    const secondAdmin = seed('admin2@example.test', { roles: ['ADMIN'], permissions: ADMIN_PERMISSIONS });
    seed('super@example.test', { roles: ['SUPER_ADMIN'], permissions: [...ADMIN_PERMISSIONS, 'identity.roles.assign'] });
    ids = { member: member.id, other: other.id, admin: admin.id, secondAdmin: secondAdmin.id };

    const store = testApp.realEstate.store;
    const house = store.seedCategory({ slug: 'nha-rieng', name: 'Nhà riêng', allowedTransactionTypes: ['SALE', 'RENT'] });
    const province = store.seedLocation({ slug: 'ho-chi-minh', name: 'TP. Hồ Chí Minh', level: 'PROVINCE' });
    const ward = store.seedLocation({ slug: 'phuong-ben-nghe', name: 'Phường Bến Nghé', level: 'WARD', parentId: province.id });
    catalog = { houseId: house.id, wardId: ward.id };

    tokens = {
      member: await login('member@example.test'),
      employee: await login('employee@example.test'),
      admin: await login('admin@example.test'),
      superAdmin: await login('super@example.test'),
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
      headers: {
        'content-type': 'application/json',
        ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  }

  describe('phân quyền', () => {
    it.each(['/admin/overview', '/admin/users', '/admin/listings'])('%s: 401 khi chưa đăng nhập, 403 với thành viên và nhân viên không có quyền', async (path) => {
      expect((await call('GET', path)).status).toBe(401);
      expect((await call('GET', path, { token: tokens.member })).status).toBe(403);
      expect((await call('GET', path, { token: tokens.employee })).status).toBe(403);
    });
  });

  describe('GET /admin/overview', () => {
    it('trả số liệu từ truy vấn, chuỗi 14 ngày mặc định', async () => {
      const response = await call('GET', '/admin/overview', { token: tokens.admin });
      expect(response.status).toBe(200);
      const body = (await response.json()) as { pendingModeration: number; daily: unknown[] };
      expect(body.pendingModeration).toBe(2);
      expect(body.daily).toHaveLength(14);
      expect(testApp.adminOverview.calls.at(-1)?.days).toBe(14);
    });

    it('kiểm tra tham số days', async () => {
      expect((await call('GET', '/admin/overview?days=30', { token: tokens.admin })).status).toBe(200);
      expect((await call('GET', '/admin/overview?days=3', { token: tokens.admin })).status).toBe(400);
    });
  });

  describe('GET /admin/listings', () => {
    it('liệt kê mọi trạng thái, lọc theo trạng thái và tìm tiêu đề', async () => {
      const create = async (title: string) => {
        const response = await call('POST', '/me/listings', {
          token: tokens.member,
          body: { transactionType: 'SALE', categoryId: catalog.houseId, locationId: catalog.wardId, title },
        });
        expect(response.status).toBe(201);
        return ((await response.json()) as { id: string }).id;
      };
      const first = await create('Nhà phố Quận 1 hẻm xe hơi');
      await create('Căn hộ view sông');

      const all = await call('GET', '/admin/listings', { token: tokens.admin });
      expect(all.status).toBe(200);
      const page = (await all.json()) as { totalItems: number; items: { id: string; status: string; title: string; member: { id: string } }[] };
      expect(page.totalItems).toBe(2);
      expect(page.items.every((item) => item.status === 'DRAFT' && item.member.id === ids.member)).toBe(true);
      expect(JSON.stringify(page)).not.toContain('ownerPhone');

      const search = (await (await call('GET', '/admin/listings?q=qu%E1%BA%ADn%201', { token: tokens.admin })).json()) as { items: { id: string }[] };
      expect(search.items.map((item) => item.id)).toEqual([first]);

      const pending = (await (await call('GET', '/admin/listings?status=PENDING_REVIEW', { token: tokens.admin })).json()) as { totalItems: number };
      expect(pending.totalItems).toBe(0);
      expect((await call('GET', '/admin/listings?status=WRONG', { token: tokens.admin })).status).toBe(400);
    });
  });

  describe('/admin/users', () => {
    it('liệt kê và tìm theo tên, không trả password hash', async () => {
      const response = await call('GET', '/admin/users?q=th%C3%A0nh%20vi%C3%AAn', { token: tokens.admin });
      expect(response.status).toBe(200);
      const body = (await response.json()) as { totalItems: number; items: { id: string; status: string }[] };
      expect(body.items.map((item) => item.id)).toEqual([ids.member]);
      expect(JSON.stringify(body)).not.toMatch(/passwordHash|failedLoginCount/);

      const admins = (await (await call('GET', '/admin/users?role=ADMIN', { token: tokens.admin })).json()) as { totalItems: number };
      expect(admins.totalItems).toBe(2);
    });

    it('khóa tài khoản: thu hồi phiên, chặn đăng nhập, ghi audit; mở khóa thì đăng nhập lại được', async () => {
      const otherToken = await login('other@example.test');
      const suspend = await call('POST', `/admin/users/${ids.other}/suspend`, { token: tokens.admin, body: { reasonCode: 'SPAM' } });
      expect(suspend.status).toBe(200);
      expect(((await suspend.json()) as { status: string }).status).toBe('SUSPENDED');

      expect((await call('GET', '/auth/me', { token: otherToken })).status).toBe(401);
      expect((await call('POST', '/auth/login', { body: { email: 'other@example.test', password: PASSWORD } })).status).toBe(403);
      expect(testApp.fakes.audit.events).toContainEqual(
        expect.objectContaining({ type: 'ACCOUNT_SUSPENDED', userId: ids.other, actorId: ids.admin, reason: 'SPAM' }),
      );

      // Khóa lần nữa: trạng thái không còn ACTIVE.
      expect((await call('POST', `/admin/users/${ids.other}/suspend`, { token: tokens.admin, body: { reasonCode: 'SPAM' } })).status).toBe(409);

      const reactivate = await call('POST', `/admin/users/${ids.other}/reactivate`, { token: tokens.admin });
      expect(reactivate.status).toBe(200);
      expect(((await reactivate.json()) as { status: string }).status).toBe('ACTIVE');
      expect(testApp.fakes.audit.events).toContainEqual(expect.objectContaining({ type: 'ACCOUNT_REACTIVATED', userId: ids.other, actorId: ids.admin }));
      await login('other@example.test');
    });

    it('không tự khóa mình, ADMIN không khóa ADMIN khác; SUPER_ADMIN thì được', async () => {
      const body = { reasonCode: 'OTHER' };
      expect((await call('POST', `/admin/users/${ids.admin}/suspend`, { token: tokens.admin, body })).status).toBe(403);
      expect((await call('POST', `/admin/users/${ids.secondAdmin}/suspend`, { token: tokens.admin, body })).status).toBe(403);
      expect((await call('POST', `/admin/users/${ids.secondAdmin}/suspend`, { token: tokens.superAdmin, body })).status).toBe(200);
      expect((await call('POST', `/admin/users/${ids.secondAdmin}/reactivate`, { token: tokens.superAdmin })).status).toBe(200);
    });

    it('kiểm tra đầu vào và tài khoản không tồn tại', async () => {
      expect((await call('POST', `/admin/users/${ids.member}/suspend`, { token: tokens.admin, body: { reasonCode: 'Nói tự do' } })).status).toBe(400);
      expect((await call('POST', `/admin/users/${ids.member}/suspend`, { token: tokens.admin, body: {} })).status).toBe(400);
      expect((await call('GET', '/admin/users/not-a-uuid', { token: tokens.admin })).status).toBe(400);
      expect((await call('GET', '/admin/users/00000000-0000-4000-8000-000000000000', { token: tokens.admin })).status).toBe(404);
      expect((await call('POST', `/admin/users/${ids.member}/suspend`, { token: tokens.member, body: { reasonCode: 'SPAM' } })).status).toBe(403);
    });
  });

  describe('nhân sự: tạo tài khoản và đổi role', () => {
    const STAFF = { displayName: 'Lê Văn Sales', email: 'sales.le@example.test', role: 'EMPLOYEE', initialPassword: 'Mat khau khoi tao 2026!' };

    it('cần cả identity.users.manage và identity.roles.assign', async () => {
      expect((await call('POST', '/admin/users/staff', { token: tokens.admin, body: STAFF })).status).toBe(403);
      expect((await call('POST', '/admin/users/staff', { token: tokens.member, body: STAFF })).status).toBe(403);
    });

    it('tạo nhân viên đăng nhập được ngay; email trùng bị từ chối; không tạo ADMIN; mật khẩu không vào audit', async () => {
      expect((await call('POST', '/admin/users/staff', { token: tokens.superAdmin, body: { ...STAFF, role: 'ADMIN' } })).status).toBe(400);
      expect((await call('POST', '/admin/users/staff', { token: tokens.superAdmin, body: { ...STAFF, initialPassword: 'ngan' } })).status).toBe(400);
      const created = await call('POST', '/admin/users/staff', { token: tokens.superAdmin, body: STAFF });
      expect(created.status).toBe(201);
      expect(await created.json()).toMatchObject({ roles: ['EMPLOYEE'], status: 'ACTIVE', emailVerified: true });
      expect((await call('POST', '/admin/users/staff', { token: tokens.superAdmin, body: STAFF })).status).toBe(409);
      const login = await call('POST', '/auth/login', { body: { email: STAFF.email, password: STAFF.initialPassword } });
      expect(login.status).toBe(200);
      expect(JSON.stringify(testApp.platform.audit.entries)).not.toContain(STAFF.initialPassword);
      expect(testApp.platform.audit.actions()).toContain('STAFF_CREATED');
    });

    it('đổi role: thu hồi phiên, ghi audit; không gán ADMIN, không đổi tài khoản cùng cấp', async () => {
      const memberToken = await login('member@example.test');
      const promote = await call('POST', `/admin/users/${ids.member}/role`, { token: tokens.superAdmin, body: { role: 'TEAM_LEAD' } });
      expect(promote.status).toBe(200);
      expect(((await promote.json()) as { roles: string[] }).roles).toEqual(['TEAM_LEAD']);
      expect((await call('GET', '/auth/me', { token: memberToken })).status).toBe(401);
      expect(testApp.platform.audit.entries).toContainEqual(expect.objectContaining({ action: 'ROLE_CHANGED', targetId: ids.member }));

      expect((await call('POST', `/admin/users/${ids.member}/role`, { token: tokens.superAdmin, body: { role: 'ADMIN' } })).status).toBe(400);
      expect((await call('POST', `/admin/users/${ids.secondAdmin}/role`, { token: tokens.admin, body: { role: 'MEMBER' } })).status).toBe(403);
      // Trả lại như cũ cho các test khác.
      expect((await call('POST', `/admin/users/${ids.member}/role`, { token: tokens.superAdmin, body: { role: 'MEMBER' } })).status).toBe(200);
    });
  });
});
