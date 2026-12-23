import { Empty, ErrorBox, Loading, PageHeader } from '../components/ui';
import { ROLE_LABEL } from '../lib/format';
import type { Role } from '../lib/types';
import { useApi } from '../lib/useApi';

/** Ánh xạ vai trò nghiệp vụ (Master Prompt) sang role hệ thống hiện có. */
const BUSINESS_ROLES: { business: string; system: string }[] = [
  { business: 'Admin', system: 'SUPER_ADMIN / ADMIN' },
  { business: 'Moderator (kiểm duyệt)', system: 'ADMIN (permission real_estate.listings.moderate)' },
  { business: 'Sales Manager', system: 'TEAM_LEAD (chưa cấp permission — chờ module CRM)' },
  { business: 'Sales', system: 'EMPLOYEE (chưa cấp permission — chờ module CRM)' },
  { business: 'Member', system: 'MEMBER' },
  { business: 'Guest', system: 'Không đăng nhập' },
];

export function RolesPage() {
  const { data, error, loading, reload } = useApi<{ roles: Role[] }>('/identity/roles');
  return (
    <>
      <PageHeader title="Nhân sự & phân quyền" description="Role và permission đọc từ database. Gán role cho tài khoản chưa có API." />
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : null}
      <div className="grid-2">
        <section className="card card-flush">
          <table className="table">
            <thead>
              <tr>
                <th>Role</th>
                <th>Permission</th>
              </tr>
            </thead>
            <tbody>
              {data?.roles.map((role) => (
                <tr key={role.code}>
                  <td>
                    <div className="cell-title">{ROLE_LABEL[role.code] ?? role.name}</div>
                    <div className="muted small">{role.code}</div>
                  </td>
                  <td className="small">{role.permissions.length ? role.permissions.join(', ') : <span className="muted">Chưa có</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data && data.roles.length === 0 ? <Empty>Không có role.</Empty> : null}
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
