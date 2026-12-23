import { Argon2PasswordHasher } from '../src/modules/identity/shared/password-hasher.js';
import { createTestApp, type TestApp } from './support/test-app.js';

const PASSWORD = 'Mat khau CRM an toan 2026';
const ADMIN_PERMS = ['crm.leads.read', 'crm.leads.work', 'crm.leads.manage', 'crm.reports.read'];

/** CRM pipeline: phân công, Kanban, lịch sử chăm sóc, lịch hẹn, giao dịch, thống kê, phạm vi dữ liệu của Sales. */
describe('CRM pipeline (e2e)', () => {
  let testApp: TestApp;
  let tokens: { admin: string; manager: string; salesA: string; salesB: string; member: string };
  let ids: { admin: string; manager: string; salesA: string; salesB: string; member: string };

  beforeAll(async () => {
    testApp = await createTestApp();
    const passwordHash = await new Argon2PasswordHasher().hash(PASSWORD);
    const seed = (email: string, extra: Record<string, unknown>) => testApp.fakes.store.seedUser({ email, passwordHash, ...extra });
    const admin = seed('admin@example.test', { displayName: 'Quản trị', roles: ['ADMIN'], permissions: ADMIN_PERMS });
    const manager = seed('manager@example.test', { displayName: 'Trưởng nhóm', roles: ['TEAM_LEAD'], permissions: ADMIN_PERMS });
    const salesA = seed('sales.a@example.test', { displayName: 'Sales A', roles: ['EMPLOYEE'], permissions: ['crm.leads.work'] });
    const salesB = seed('sales.b@example.test', { displayName: 'Sales B', roles: ['EMPLOYEE'], permissions: ['crm.leads.work'] });
    const member = seed('member@example.test', { displayName: 'Thành viên', roles: ['MEMBER'], permissions: [] });
    ids = { admin: admin.id, manager: manager.id, salesA: salesA.id, salesB: salesB.id, member: member.id };
    tokens = {
      admin: await login('admin@example.test'),
      manager: await login('manager@example.test'),
      salesA: await login('sales.a@example.test'),
      salesB: await login('sales.b@example.test'),
      member: await login('member@example.test'),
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

  async function json<T>(response: Response, status = 200): Promise<T> {
    const body = await response.text();
    expect(response.status, body).toBe(status);
    return JSON.parse(body) as T;
  }

  /** Khách gửi form công khai → Lead NEW. */
  async function publicLead(phone: string, name = 'Khách Hàng'): Promise<string> {
    const response = await call('POST', '/leads', {
      body: { source: 'CONSULTATION', fullName: name, phone, interest: 'Căn hộ 2 phòng ngủ', consent: true, consentVersion: '2026-12' },
    });
    expect(response.status).toBe(202);
    const lead = testApp.leads.leads.find((candidate) => testApp.leads.contacts.find((contact) => contact.id === candidate.contactId)?.phone === phone);
    if (!lead) throw new Error('lead not stored');
    return lead.id;
  }

  type Detail = {
    id: string;
    status: string;
    assignee: { id: string } | null;
    activities: { type: string; toStatus: string | null }[];
    appointments: { id: string; status: string }[];
    deals: { id: string; status: string }[];
    firstContactedAt: string | null;
    closedAt: string | null;
    lostReason: string | null;
  };

  it('phân quyền: thành viên và khách không vào được CRM; Sales không phân công hay xem thống kê', async () => {
    expect((await call('GET', '/crm/leads')).status).toBe(401);
    expect((await call('GET', '/crm/leads', { token: tokens.member })).status).toBe(403);
    expect((await call('GET', '/crm/stats', { token: tokens.salesA })).status).toBe(403);
    expect((await call('POST', '/crm/leads', { token: tokens.salesA, body: { fullName: 'A', phone: '0900000001' } })).status).toBe(403);
  });

  it('luồng đầy đủ: phân công → gọi → hẹn xem nhà → hoàn thành → giao dịch → hoàn tất', async () => {
    const leadId = await publicLead('0912000001');

    // Sales A chưa được giao: không thấy Lead (404 như không tồn tại).
    expect((await call('GET', `/crm/leads/${leadId}`, { token: tokens.salesA })).status).toBe(404);

    // Quản lý phân công cho Sales A → ASSIGNED, Sales A nhận thông báo, audit ghi lại.
    let lead = await json<Detail>(await call('POST', `/crm/leads/${leadId}/assign`, { token: tokens.manager, body: { assigneeId: ids.salesA } }));
    expect(lead).toMatchObject({ status: 'ASSIGNED', assignee: { id: ids.salesA } });
    expect(testApp.platform.notifier.forUser(ids.salesA).map((item) => item.type)).toContain('LEAD_ASSIGNED');
    expect(testApp.platform.audit.actions()).toContain('LEAD_ASSIGNED');

    // Sales B vẫn không thấy; danh sách của Sales A chỉ có Lead của mình.
    expect((await call('GET', `/crm/leads/${leadId}`, { token: tokens.salesB })).status).toBe(404);
    const mine = await json<{ items: { id: string }[] }>(await call('GET', '/crm/leads', { token: tokens.salesA }));
    expect(mine.items.map((item) => item.id)).toEqual([leadId]);

    // Không nhảy cóc trạng thái.
    expect((await call('POST', `/crm/leads/${leadId}/status`, { token: tokens.salesA, body: { status: 'WON' } })).status).toBe(409);

    // Ghi cuộc gọi → tự chuyển CONTACTED, có first_contacted_at.
    await json(await call('POST', `/crm/leads/${leadId}/activities`, { token: tokens.salesA, body: { type: 'CALL', body: 'Khách muốn xem cuối tuần' } }), 201);
    lead = await json<Detail>(await call('GET', `/crm/leads/${leadId}`, { token: tokens.salesA }));
    expect(lead.status).toBe('CONTACTED');
    expect(lead.firstContactedAt).not.toBeNull();

    // Đặt lịch hẹn → VIEWING_SCHEDULED; lịch trong quá khứ bị từ chối.
    const past = new Date(testApp.fakes.clock.now().getTime() - 86_400_000).toISOString();
    expect((await call('POST', `/crm/leads/${leadId}/appointments`, { token: tokens.salesA, body: { scheduledAt: past, location: 'Văn phòng Asteria' } })).status).toBe(422);
    // Sales không đặt lịch cho người khác.
    const future = new Date(testApp.fakes.clock.now().getTime() + 2 * 86_400_000).toISOString();
    expect(
      (await call('POST', `/crm/leads/${leadId}/appointments`, { token: tokens.salesA, body: { scheduledAt: future, location: 'Văn phòng', staffId: ids.salesB } })).status,
    ).toBe(403);
    lead = await json<Detail>(await call('POST', `/crm/leads/${leadId}/appointments`, { token: tokens.salesA, body: { scheduledAt: future, location: 'Văn phòng Asteria, Quận 1' } }), 201);
    expect(lead.status).toBe('VIEWING_SCHEDULED');
    const appointmentId = lead.appointments[0]?.id;

    // Hoàn thành lịch hẹn cần ghi kết quả.
    expect((await call('PATCH', `/crm/appointments/${appointmentId}`, { token: tokens.salesA, body: { status: 'COMPLETED' } })).status).toBe(400);
    const done = await json<{ status: string; outcome: string }>(
      await call('PATCH', `/crm/appointments/${appointmentId}`, { token: tokens.salesA, body: { status: 'COMPLETED', outcome: 'Khách ưng, muốn thương lượng giá' } }),
    );
    expect(done).toMatchObject({ status: 'COMPLETED', outcome: 'Khách ưng, muốn thương lượng giá' });
    expect((await call('PATCH', `/crm/appointments/${appointmentId}`, { token: tokens.salesA, body: { status: 'CANCELLED' } })).status).toBe(409);

    // Ghi nhận giao dịch → NEGOTIATING; tiền cọc không vượt giá chốt.
    expect(
      (await call('POST', `/crm/leads/${leadId}/deals`, { token: tokens.salesA, body: { transactionType: 'SALE', agreedPrice: 100, depositAmount: 200 } })).status,
    ).toBe(400);
    expect(
      (await call('POST', `/crm/leads/${leadId}/deals`, { token: tokens.salesA, body: { transactionType: 'SALE', agreedPrice: 100, commissionAmount: 101 } })).status,
    ).toBe(400);
    lead = await json<Detail>(
      await call('POST', `/crm/leads/${leadId}/deals`, {
        token: tokens.salesA,
        body: { transactionType: 'SALE', agreedPrice: 5_200_000_000, depositAmount: 200_000_000, commissionAmount: 52_000_000 },
      }),
      201,
    );
    expect(lead.status).toBe('NEGOTIATING');
    const dealId = lead.deals[0]?.id;

    expect((await call('PATCH', `/crm/deals/${dealId}`, { token: tokens.salesB, body: { status: 'COMPLETED' } })).status).toBe(404);
    await json(await call('PATCH', `/crm/deals/${dealId}`, { token: tokens.salesA, body: { status: 'CONTRACT_SIGNED' } }));
    await json(await call('PATCH', `/crm/deals/${dealId}`, { token: tokens.salesA, body: { status: 'COMPLETED' } }));
    expect((await call('PATCH', `/crm/deals/${dealId}`, { token: tokens.salesA, body: { status: 'CANCELLED' } })).status).toBe(409);

    lead = await json<Detail>(await call('GET', `/crm/leads/${leadId}`, { token: tokens.salesA }));
    expect(lead.status).toBe('WON');
    expect(lead.closedAt).not.toBeNull();
    // Lịch sử chăm sóc đủ các bước.
    const types = lead.activities.map((activity) => activity.type);
    expect(types).toEqual(expect.arrayContaining(['ASSIGNMENT', 'CALL', 'STATUS_CHANGE', 'APPOINTMENT', 'DEAL']));
    // Phương án B: chi tiết Lead không chứa thông tin liên hệ chủ nhà.
    expect(JSON.stringify(lead)).not.toMatch(/ownerPhone|ownerName/);

    // Thống kê.
    const stats = await json<{ totals: { won: number }; conversionRate: number; deals: { completedValue: number }; staff: { staff: { id: string }; won: number }[] }>(
      await call('GET', '/crm/stats?days=30', { token: tokens.manager }),
    );
    expect(stats.totals.won).toBe(1);
    expect(stats.conversionRate).toBe(100);
    expect(stats.deals.completedValue).toBe(5_200_000_000);
    expect(stats.staff.find((row) => row.staff.id === ids.salesA)?.won).toBe(1);
  });

  it('LOST cần lý do; mở lại về CONTACTED; Lead đã đóng không phân công lại được', async () => {
    const leadId = await publicLead('0912000002');
    await json(await call('POST', `/crm/leads/${leadId}/assign`, { token: tokens.admin, body: { assigneeId: ids.salesB } }));
    expect((await call('POST', `/crm/leads/${leadId}/status`, { token: tokens.salesB, body: { status: 'LOST' } })).status).toBe(400);
    let lead = await json<Detail>(await call('POST', `/crm/leads/${leadId}/status`, { token: tokens.salesB, body: { status: 'LOST', lostReason: 'Khách đã mua nơi khác' } }));
    expect(lead).toMatchObject({ status: 'LOST', lostReason: 'Khách đã mua nơi khác' });
    expect((await call('POST', `/crm/leads/${leadId}/assign`, { token: tokens.admin, body: { assigneeId: ids.salesA } })).status).toBe(409);
    lead = await json<Detail>(await call('POST', `/crm/leads/${leadId}/status`, { token: tokens.salesB, body: { status: 'CONTACTED', note: 'Khách quay lại' } }));
    expect(lead).toMatchObject({ status: 'CONTACTED', lostReason: null, closedAt: null });
  });

  it('thu hồi phân công đưa ASSIGNED về NEW; chỉ giao cho nhân viên đang hoạt động', async () => {
    const leadId = await publicLead('0912000003');
    expect((await call('POST', `/crm/leads/${leadId}/assign`, { token: tokens.admin, body: { assigneeId: ids.member } })).status).toBe(422);
    await json(await call('POST', `/crm/leads/${leadId}/assign`, { token: tokens.admin, body: { assigneeId: ids.salesA } }));
    const lead = await json<Detail>(await call('POST', `/crm/leads/${leadId}/assign`, { token: tokens.admin, body: { assigneeId: null } }));
    expect(lead).toMatchObject({ status: 'NEW', assignee: null });
  });

  it('Lead thủ công (MANUAL) giao luôn cho Sales; form công khai không nhận nguồn MANUAL', async () => {
    const lead = await json<Detail & { source: string }>(
      await call('POST', '/crm/leads', {
        token: tokens.manager,
        body: { fullName: 'Khách Gọi Hotline', phone: '0912000004', interest: 'Nhà phố Quận 7', assigneeId: ids.salesB },
      }),
      201,
    );
    expect(lead).toMatchObject({ source: 'MANUAL', status: 'ASSIGNED', assignee: { id: ids.salesB } });
    expect(testApp.platform.notifier.forUser(ids.salesB).some((item) => item.type === 'LEAD_ASSIGNED')).toBe(true);
    const response = await call('POST', '/leads', {
      body: { source: 'MANUAL', fullName: 'Bot', phone: '0912000005', consent: true, consentVersion: '2026-12' },
    });
    expect(response.status).toBe(400);
  });

  it('Kanban: cột theo trạng thái; Sales chỉ thấy Lead của mình', async () => {
    const board = await json<{ columns: { status: string; total: number; items: { assignee: { id: string } | null }[] }[] }>(
      await call('GET', '/crm/board', { token: tokens.salesA }),
    );
    expect(board.columns.map((column) => column.status)).toEqual(['NEW', 'ASSIGNED', 'CONTACTED', 'QUALIFIED', 'VIEWING_SCHEDULED', 'NEGOTIATING', 'WON', 'LOST']);
    const assignees = board.columns.flatMap((column) => column.items.map((item) => item.assignee?.id));
    expect(assignees.every((id) => id === ids.salesA)).toBe(true);
    const all = await json<{ columns: { total: number }[] }>(await call('GET', '/crm/board', { token: tokens.admin }));
    expect(all.columns.reduce((sum, column) => sum + column.total, 0)).toBeGreaterThan(assignees.length);
  });

  it('lịch hẹn và giao dịch: Sales chỉ thấy của mình', async () => {
    const appointmentsB = await json<{ items: { staff: { id: string } }[] }>(await call('GET', '/crm/appointments', { token: tokens.salesB }));
    expect(appointmentsB.items.every((item) => item.staff.id === ids.salesB)).toBe(true);
    const dealsB = await json<{ totalItems: number }>(await call('GET', '/crm/deals', { token: tokens.salesB }));
    expect(dealsB.totalItems).toBe(0);
    const dealsAdmin = await json<{ totalItems: number }>(await call('GET', '/crm/deals', { token: tokens.admin }));
    expect(dealsAdmin.totalItems).toBe(1);
  });
});
