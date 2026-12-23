import { type FormEvent, useState } from 'react';
import { Badge, ConfirmDialog, Empty, ErrorBox, Loading, PageHeader, Pager } from '../components/ui';
import { ApiError, query } from '../lib/api';
import { formatDateTime, ROLE_LABEL, SUSPEND_REASON_LABEL, USER_STATUS_LABEL } from '../lib/format';
import { isAdmin, useCurrentUser, useSession } from '../lib/session';
import type { AdminUser, Page, RoleCode } from '../lib/types';
import { useApi } from '../lib/useApi';
import { useFilters } from '../lib/useFilters';

const RANK: RoleCode[] = ['MEMBER', 'EMPLOYEE', 'TEAM_LEAD', 'ADMIN', 'SUPER_ADMIN'];
const rank = (roles: RoleCode[]) => Math.max(...roles.map((role) => RANK.indexOf(role)), 0);

const STATUS_TONE = { ACTIVE: 'good', PENDING_VERIFICATION: 'warning', SUSPENDED: 'critical', DISABLED: 'neutral' } as const;

export function MembersPage() {
  const me = useCurrentUser();
  const { request } = useSession();
  const { values, page, update } = useFilters(['q', 'status', 'role'] as const);
  const [search, setSearch] = useState(values.q);
  const { data, error, loading, reload } = useApi<Page<AdminUser>>(`/admin/users${query({ ...values, page, pageSize: 20 })}`);
  const [target, setTarget] = useState<{ user: AdminUser; action: 'suspend' | 'reactivate' } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<ApiError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  /** Giao diện chỉ ẩn nút; API vẫn kiểm tra quyền và thứ bậc role. */
  const canManage = (user: AdminUser) => isAdmin(me) && user.id !== me.id && rank(user.roles) < RANK.indexOf(me.role);

  function submit(event: FormEvent) {
    event.preventDefault();
    update({ q: search.trim() });
  }

  async function confirm() {
    if (!target || busy) return;
    setBusy(true);
    setActionError(null);
    try {
      const path = `/admin/users/${target.user.id}/${target.action}`;
      await request(path, { method: 'POST', body: target.action === 'suspend' ? { reasonCode: reason } : undefined });
      setNotice(target.action === 'suspend' ? `Đã khóa tài khoản ${target.user.displayName}. Mọi phiên đăng nhập đã bị thu hồi.` : `Đã mở khóa tài khoản ${target.user.displayName}.`);
      setTarget(null);
      reload();
    } catch (caught) {
      setActionError(caught instanceof ApiError ? caught : new ApiError(0, null, 'Đã có lỗi xảy ra.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Thành viên" description="Tài khoản trong hệ thống. Khóa tài khoản sẽ chặn đăng nhập, thu hồi mọi phiên và ghi nhật ký kiểm toán." />
      {notice ? (
        <div className="alert alert-success" role="status">
          {notice}
        </div>
      ) : null}
      <form className="filters" onSubmit={submit} role="search">
        <input type="search" placeholder="Tìm tên, email, số điện thoại" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Tìm tài khoản" />
        <select value={values.status} onChange={(event) => update({ status: event.target.value })} aria-label="Trạng thái">
          <option value="">Mọi trạng thái</option>
          {Object.entries(USER_STATUS_LABEL).map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
        <select value={values.role} onChange={(event) => update({ role: event.target.value })} aria-label="Vai trò">
          <option value="">Mọi vai trò</option>
          {Object.entries(ROLE_LABEL).map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
        <button type="submit" className="btn">
          Tìm
        </button>
      </form>
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : null}
      {data && data.items.length === 0 ? <Empty>Không có tài khoản phù hợp.</Empty> : null}
      {data && data.items.length > 0 ? (
        <div className="card card-flush">
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Tài khoản</th>
                  <th>Vai trò</th>
                  <th>Trạng thái</th>
                  <th>Xác minh</th>
                  <th>Tạo lúc</th>
                  <th>Đăng nhập gần nhất</th>
                  <th aria-label="Thao tác" />
                </tr>
              </thead>
              <tbody>
                {data.items.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <div className="cell-title">{user.displayName || '(Chưa đặt tên)'}</div>
                      <div className="muted small">{[user.email, user.phone].filter(Boolean).join(' · ') || '—'}</div>
                    </td>
                    <td>{user.roles.map((role) => ROLE_LABEL[role] ?? role).join(', ') || '—'}</td>
                    <td>
                      <Badge tone={STATUS_TONE[user.status]}>{USER_STATUS_LABEL[user.status]}</Badge>
                      {user.loginLocked ? <div className="muted small">Tạm khóa do sai mật khẩu</div> : null}
                      {user.deletionRequested ? <div className="muted small">Đã yêu cầu xóa</div> : null}
                    </td>
                    <td className="small">
                      {user.demo.registered ? (
                        <>
                          <Badge tone="info">Demo</Badge> Email {user.demo.emailStepDone ? '✓' : '—'} · CCCD {user.demo.identityStepDone ? '✓' : '—'}
                        </>
                      ) : (
                        <>
                          Email {user.emailVerified ? '✓' : '—'} · SĐT {user.phoneVerified ? '✓' : '—'}
                        </>
                      )}
                    </td>
                    <td>{formatDateTime(user.createdAt)}</td>
                    <td>{formatDateTime(user.lastLoginAt)}</td>
                    <td className="actions">
                      {canManage(user) && user.status === 'ACTIVE' ? (
                        <button
                          type="button"
                          className="btn btn-small btn-danger"
                          onClick={() => {
                            setReason('');
                            setActionError(null);
                            setTarget({ user, action: 'suspend' });
                          }}
                        >
                          Khóa
                        </button>
                      ) : null}
                      {canManage(user) && user.status === 'SUSPENDED' ? (
                        <button
                          type="button"
                          className="btn btn-small"
                          onClick={() => {
                            setActionError(null);
                            setTarget({ user, action: 'reactivate' });
                          }}
                        >
                          Mở khóa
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

      <ConfirmDialog
        open={target !== null}
        title={target?.action === 'suspend' ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
        confirmLabel={target?.action === 'suspend' ? 'Khóa tài khoản' : 'Mở khóa'}
        tone={target?.action === 'suspend' ? 'danger' : 'primary'}
        busy={busy}
        error={actionError}
        confirmDisabled={target?.action === 'suspend' && !reason}
        onConfirm={() => void confirm()}
        onClose={() => setTarget(null)}
      >
        {target?.action === 'suspend' ? (
          <>
            <p>
              Tài khoản <strong>{target.user.displayName}</strong> sẽ không đăng nhập được và bị đăng xuất khỏi mọi thiết bị. Tin đăng hiện có không bị xóa.
            </p>
            <label className="field">
              <span>Lý do (ghi vào nhật ký kiểm toán)</span>
              <select value={reason} onChange={(event) => setReason(event.target.value)} required>
                <option value="">— Chọn lý do —</option>
                {Object.entries(SUSPEND_REASON_LABEL).map(([code, label]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </>
        ) : (
          <p>
            Mở khóa <strong>{target?.user.displayName}</strong>? Tài khoản sẽ đăng nhập lại được.
          </p>
        )}
      </ConfirmDialog>
    </>
  );
}
