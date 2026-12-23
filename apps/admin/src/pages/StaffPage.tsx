import { type FormEvent, useState } from 'react';
import { Field, FormDialog, Tabs } from '../components/Modal';
import { Badge, Empty, ErrorBox, Loading, PageHeader, Pager } from '../components/ui';
import { query } from '../lib/api';
import { AUDIT_ACTION_LABEL, formatDateTime, ROLE_LABEL, USER_STATUS_LABEL } from '../lib/format';
import { highestRank, roleRank } from '../lib/roles';
import { isAdmin, useCurrentUser } from '../lib/session';
import type { AdminUser, AuditLog, Page, Role, RoleCode } from '../lib/types';
import { useAction } from '../lib/useAction';
import { useApi } from '../lib/useApi';
import { useFilters } from '../lib/useFilters';

type Tab = 'staff' | 'roles' | 'audit';
const ASSIGNABLE: RoleCode[] = ['MEMBER', 'EMPLOYEE', 'TEAM_LEAD'];

export function StaffPage() {
  const { values, update } = useFilters(['tab'] as const);
  const tab: Tab = values.tab === 'roles' || values.tab === 'audit' ? values.tab : 'staff';
  return (
    <>
      <PageHeader title="Nhân sự & phân quyền" description="Tài khoản nhân viên, vai trò và nhật ký thao tác quản trị." />
      <div className="toolbar">
        <Tabs<Tab>
          label="Mục"
          value={tab}
          options={[
            { value: 'staff', label: 'Nhân viên' },
            { value: 'roles', label: 'Vai trò & quyền' },
            { value: 'audit', label: 'Nhật ký kiểm toán' },
          ]}
          onChange={(next) => update({ tab: next === 'staff' ? '' : next })}
        />
      </div>
      {tab === 'staff' ? <StaffTab /> : tab === 'roles' ? <RolesTab /> : <AuditTab />}
    </>
  );
}

function StaffTab() {
  const me = useCurrentUser();
  const { values, page, update } = useFilters(['q', 'role'] as const);
  const role = values.role || 'EMPLOYEE';
  const [search, setSearch] = useState(values.q);
  const { data, error, loading, reload } = useApi<Page<AdminUser>>(`/admin/users${query({ q: values.q, role: values.q ? values.role : role, page, pageSize: 20 })}`);
  const [creating, setCreating] = useState(false);
  const [target, setTarget] = useState<AdminUser | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const canChange = (user: AdminUser) => isAdmin(me) && user.id !== me.id && highestRank(user.roles) < roleRank(me.role) && user.status === 'ACTIVE';

  function submit(event: FormEvent) {
    event.preventDefault();
    update({ q: search.trim() });
  }

  return (
    <>
      {notice ? (
        <div className="alert alert-success" role="status">
          {notice}
        </div>
      ) : null}
      <div className="toolbar">
        <form className="filters" onSubmit={submit} role="search">
          <input type="search" placeholder="Tìm mọi tài khoản theo tên, email, SĐT" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Tìm tài khoản" />
          <select value={values.role} onChange={(event) => update({ role: event.target.value })} aria-label="Vai trò">
            {values.q ? <option value="">Mọi vai trò</option> : null}
            {(['EMPLOYEE', 'TEAM_LEAD', 'ADMIN', 'SUPER_ADMIN', 'MEMBER'] as RoleCode[]).map((code) => (
              <option key={code} value={code === 'EMPLOYEE' && !values.q ? '' : code}>
                {ROLE_LABEL[code]}
              </option>
            ))}
          </select>
          <button type="submit" className="btn">
            Tìm
          </button>
        </form>
        {isAdmin(me) ? (
          <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
            + Tạo tài khoản nhân viên
          </button>
        ) : null}
      </div>
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : null}
      {data && data.items.length === 0 ? <Empty>Không có tài khoản phù hợp.</Empty> : null}
      {data && data.items.length > 0 ? (
        <div className="card card-flush">
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Họ tên</th>
                  <th>Liên hệ</th>
                  <th>Vai trò</th>
                  <th>Trạng thái</th>
                  <th>Đăng nhập gần nhất</th>
                  <th className="actions">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((user) => (
                  <tr key={user.id}>
                    <td className="cell-title">{user.displayName}</td>
                    <td className="small">{[user.email, user.phone].filter(Boolean).join(' · ') || '—'}</td>
                    <td>{user.roles.map((code) => ROLE_LABEL[code] ?? code).join(', ')}</td>
                    <td>
                      <Badge tone={user.status === 'ACTIVE' ? 'good' : user.status === 'SUSPENDED' ? 'critical' : 'neutral'}>{USER_STATUS_LABEL[user.status]}</Badge>
                    </td>
                    <td className="small">{formatDateTime(user.lastLoginAt)}</td>
                    <td className="actions">
                      {canChange(user) ? (
                        <button type="button" className="btn btn-small" onClick={() => setTarget(user)}>
                          Đổi vai trò
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={data.page} totalPages={data.totalPages} totalItems={data.totalItems} onPage={(next) => update({ page: String(next) })} />
        </div>
      ) : null}
      <CreateStaffDialog
        open={creating}
        onClose={() => setCreating(false)}
        onDone={(name) => {
          setCreating(false);
          setNotice(`Đã tạo tài khoản ${name}. Trao mật khẩu khởi tạo trực tiếp cho nhân viên và nhắc đổi mật khẩu sau lần đăng nhập đầu.`);
          reload();
        }}
      />
      <ChangeRoleDialog
        user={target}
        onClose={() => setTarget(null)}
        onDone={(name) => {
          setTarget(null);
          setNotice(`Đã đổi vai trò của ${name}. Các phiên đăng nhập cũ đã bị thu hồi để quyền mới có hiệu lực.`);
          reload();
        }}
      />
    </>
  );
}

const EMPTY_STAFF = { displayName: '', email: '', phone: '', role: 'EMPLOYEE', initialPassword: '' };

function CreateStaffDialog({ open, onClose, onDone }: { open: boolean; onClose(): void; onDone(name: string): void }) {
  const { run, busy, error, reset } = useAction();
  const [form, setForm] = useState(EMPTY_STAFF);
  const set = (key: keyof typeof EMPTY_STAFF) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));
  return (
    <FormDialog
      open={open}
      title="Tạo tài khoản nhân viên"
      submitLabel="Tạo tài khoản"
      busy={busy}
      error={error}
      onClose={() => {
        reset();
        setForm(EMPTY_STAFF);
        onClose();
      }}
      onSubmit={async () => {
        const body = { ...form, phone: form.phone.trim() || undefined };
        if (await run('/admin/users/staff', 'POST', body)) {
          const name = form.displayName;
          setForm(EMPTY_STAFF);
          onDone(name);
        }
      }}
    >
      <Field label="Họ tên *">
        <input required minLength={2} maxLength={100} value={form.displayName} onChange={set('displayName')} />
      </Field>
      <Field label="Email công ty *" hint="Dùng để đăng nhập. Doanh nghiệp cấp email nên coi như đã xác minh.">
        <input type="email" required maxLength={254} value={form.email} onChange={set('email')} autoComplete="off" />
      </Field>
      <Field label="Số di động">
        <input inputMode="tel" maxLength={20} value={form.phone} onChange={set('phone')} />
      </Field>
      <Field label="Vai trò">
        <select value={form.role} onChange={set('role')}>
          <option value="EMPLOYEE">Nhân viên Sales</option>
          <option value="TEAM_LEAD">Trưởng nhóm (Sales Manager)</option>
        </select>
      </Field>
      <Field label="Mật khẩu khởi tạo *" hint="Tối thiểu 12 ký tự. Không gửi qua chat nhóm; trao trực tiếp cho nhân viên. Mật khẩu không được ghi vào nhật ký.">
        <input type="password" required minLength={12} maxLength={128} value={form.initialPassword} onChange={set('initialPassword')} autoComplete="new-password" />
      </Field>
    </FormDialog>
  );
}

function ChangeRoleDialog({ user, onClose, onDone }: { user: AdminUser | null; onClose(): void; onDone(name: string): void }) {
  const { run, busy, error, reset } = useAction();
  const [role, setRole] = useState<RoleCode | ''>('');
  const current = user ? (user.roles.find((code) => ASSIGNABLE.includes(code)) ?? 'MEMBER') : 'MEMBER';
  const chosen = role || current;
  return (
    <FormDialog
      open={user !== null}
      title={`Đổi vai trò · ${user?.displayName ?? ''}`}
      submitLabel="Lưu vai trò"
      busy={busy}
      error={error}
      onClose={() => {
        reset();
        setRole('');
        onClose();
      }}
      onSubmit={async () => {
        if (!user) return;
        if (await run(`/admin/users/${user.id}/role`, 'POST', { role: chosen })) {
          setRole('');
          onDone(user.displayName);
        }
      }}
    >
      <Field label="Vai trò mới" hint="Quyền Quản trị chỉ cấp bằng quy trình riêng của chủ dự án, không cấp ở đây.">
        <select value={chosen} onChange={(event) => setRole(event.target.value as RoleCode)}>
          {ASSIGNABLE.map((code) => (
            <option key={code} value={code}>
              {ROLE_LABEL[code]}
            </option>
          ))}
        </select>
      </Field>
    </FormDialog>
  );
}

/** Ánh xạ vai trò nghiệp vụ sang role hệ thống. */
const BUSINESS_ROLES: { business: string; system: string }[] = [
  { business: 'Admin', system: 'SUPER_ADMIN / ADMIN' },
  { business: 'Moderator (kiểm duyệt)', system: 'ADMIN (real_estate.listings.moderate)' },
  { business: 'Sales Manager', system: 'TEAM_LEAD (xem mọi Lead, phân công, thống kê)' },
  { business: 'Sales', system: 'EMPLOYEE (chỉ Lead được giao)' },
  { business: 'Member', system: 'MEMBER' },
  { business: 'Guest', system: 'Không đăng nhập' },
];

function RolesTab() {
  const { data, error, loading, reload } = useApi<{ roles: Role[] }>('/identity/roles');
  return (
    <>
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : null}
      <div className="grid-2">
        <section className="card card-flush">
          <table className="table">
            <thead>
              <tr>
                <th>Role</th>
                <th>Permission (đọc từ database)</th>
              </tr>
            </thead>
            <tbody>
              {data?.roles.map((item) => (
                <tr key={item.code}>
                  <td>
                    <div className="cell-title">{ROLE_LABEL[item.code] ?? item.name}</div>
                    <div className="muted small">{item.code}</div>
                  </td>
                  <td className="small">{item.permissions.length ? item.permissions.join(', ') : <span className="muted">Chưa có</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="card card-flush">
          <table className="table">
            <thead>
              <tr>
                <th>Vai trò nghiệp vụ</th>
                <th>Role hệ thống</th>
              </tr>
            </thead>
            <tbody>
              {BUSINESS_ROLES.map((row) => (
                <tr key={row.business}>
                  <td>{row.business}</td>
                  <td className="small">{row.system}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </>
  );
}

function AuditTab() {
  const { values, page, update } = useFilters(['action'] as const);
  const { data, error, loading, reload } = useApi<Page<AuditLog>>(`/admin/audit-logs${query({ action: values.action, page, pageSize: 30 })}`);
  return (
    <>
      <div className="filters">
        <select value={values.action} onChange={(event) => update({ action: event.target.value })} aria-label="Thao tác">
          <option value="">Mọi thao tác</option>
          {Object.entries(AUDIT_ACTION_LABEL).map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : null}
      {data && data.items.length === 0 ? <Empty>Chưa có nhật ký.</Empty> : null}
      {data && data.items.length > 0 ? (
        <div className="card card-flush">
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Thời điểm</th>
                  <th>Người thực hiện</th>
                  <th>Thao tác</th>
                  <th>Đối tượng</th>
                  <th>Chi tiết</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((log) => (
                  <tr key={log.id}>
                    <td className="small">{formatDateTime(log.createdAt)}</td>
                    <td>{log.actor?.displayName ?? 'Hệ thống'}</td>
                    <td>{AUDIT_ACTION_LABEL[log.action] ?? log.action}</td>
                    <td className="small">
                      {log.targetType ?? '—'}
                      {log.targetId ? <div className="muted">{log.targetId.slice(0, 8)}…</div> : null}
                    </td>
                    <td className="small muted">
                      {log.metadata
                        ? Object.entries(log.metadata)
                            .map(([key, value]) => `${key}: ${String(value)}`)
                            .join(' · ')
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={data.page} totalPages={data.totalPages} totalItems={data.totalItems} onPage={(next) => update({ page: String(next) })} />
        </div>
      ) : null}
    </>
  );
}
