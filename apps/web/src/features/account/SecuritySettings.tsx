'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, type CurrentUser, type SessionView } from '../auth/api';
import { Alert, PasswordField, PasswordStrength, SubmitButton } from '../auth/components/fields';
import { useSession } from '../auth/session-context';
import { passwordStrength, validateConfirm, validateNewPassword } from '../auth/validation';
import { Panel } from './AccountShell';

function messageOf(caught: unknown): string {
  return caught instanceof ApiError ? caught.message : 'Đã có lỗi xảy ra. Vui lòng thử lại.';
}

/** Tên thiết bị ngắn gọn từ user agent (chỉ để người dùng nhận ra phiên của mình). */
function describeDevice(userAgent: string | null): string {
  if (!userAgent) return 'Thiết bị không xác định';
  const browser = /Edg\//.test(userAgent)
    ? 'Edge'
    : /Chrome\//.test(userAgent)
      ? 'Chrome'
      : /Firefox\//.test(userAgent)
        ? 'Firefox'
        : /Safari\//.test(userAgent)
          ? 'Safari'
          : 'Trình duyệt';
  const os = /Windows/.test(userAgent)
    ? 'Windows'
    : /Android/.test(userAgent)
      ? 'Android'
      : /iPhone|iPad/.test(userAgent)
        ? 'iOS'
        : /Mac OS X/.test(userAgent)
          ? 'macOS'
          : /Linux/.test(userAgent)
            ? 'Linux'
            : '';
  return os ? `${browser} trên ${os}` : browser;
}

export function SecuritySettings() {
  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl text-[#0f172a] sm:text-4xl">Bảo mật</h1>
      <ChangePassword />
      <Sessions />
      <DeleteAccount />
    </div>
  );
}

function ChangePassword() {
  const { authorized } = useSession();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [status, setStatus] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const found = {
      current: current ? null : 'Vui lòng nhập mật khẩu hiện tại.',
      password: validateNewPassword(password) ?? (password === current ? 'Mật khẩu mới phải khác mật khẩu hiện tại.' : null),
      confirm: validateConfirm(password, confirm),
    };
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;
    setPending(true);
    setStatus(null);
    try {
      await authorized<void>('/me/password', {
        method: 'POST',
        body: { currentPassword: current, password, confirmPassword: confirm },
      });
      setCurrent('');
      setPassword('');
      setConfirm('');
      setStatus({ tone: 'success', text: 'Đã đổi mật khẩu. Các thiết bị khác đã bị đăng xuất.' });
    } catch (caught) {
      setStatus({ tone: 'error', text: messageOf(caught) });
    } finally {
      setPending(false);
    }
  }

  return (
    <Panel title="Đổi mật khẩu" description="Sau khi đổi, mọi thiết bị khác sẽ bị đăng xuất.">
      <form className="max-w-lg space-y-5" noValidate onSubmit={submit}>
        {status ? <Alert tone={status.tone}>{status.text}</Alert> : null}
        <PasswordField label="Mật khẩu hiện tại" autoComplete="current-password" value={current} onChange={(event) => setCurrent(event.target.value)} error={errors.current} />
        <div>
          <PasswordField label="Mật khẩu mới" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} error={errors.password} hint="Tối thiểu 10 ký tự." />
          {password ? <PasswordStrength score={passwordStrength(password)} /> : null}
        </div>
        <PasswordField label="Nhập lại mật khẩu mới" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} error={errors.confirm} />
        <div className="sm:w-48">
          <SubmitButton pending={pending}>Đổi mật khẩu</SubmitButton>
        </div>
      </form>
    </Panel>
  );
}

function Sessions() {
  const { authorized, signOut } = useSession();
  const router = useRouter();
  const [sessions, setSessions] = useState<SessionView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setSessions((await authorized<{ sessions: SessionView[] }>('/auth/sessions')).sessions);
      setError(null);
    } catch (caught) {
      setError(messageOf(caught));
    }
  }, [authorized]);

  useEffect(() => {
    void load();
  }, [load]);

  async function revoke(id: string) {
    setBusy(id);
    try {
      await authorized<void>(`/auth/sessions/${id}`, { method: 'DELETE' });
      await load();
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setBusy(null);
    }
  }

  async function logoutAll() {
    setBusy('all');
    try {
      await authorized<void>('/auth/logout-all', { method: 'POST' });
      await signOut();
      router.replace('/dang-nhap');
    } catch (caught) {
      setError(messageOf(caught));
      setBusy(null);
    }
  }

  return (
    <Panel title="Phiên đăng nhập" description="Các thiết bị đang đăng nhập vào tài khoản của bạn.">
      {error ? <Alert>{error}</Alert> : null}
      {sessions === null && !error ? (
        <p className="text-base text-slate-500" role="status">
          Đang tải…
        </p>
      ) : null}
      {sessions ? (
        <ul className="divide-y divide-slate-200">
          {sessions.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-4 py-4">
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold text-[#0f172a]">
                  {describeDevice(item.userAgent)}
                  {item.isCurrent ? (
                    <span className="ml-2 rounded bg-[#faf6f0] px-2 py-0.5 text-xs font-semibold text-[#8a6d43]">Thiết bị này</span>
                  ) : null}
                </p>
                <p className="text-sm text-slate-500">
                  Hoạt động gần nhất: {new Date(item.lastUsedAt).toLocaleString('vi-VN')} · Hết hạn:{' '}
                  {new Date(item.expiresAt).toLocaleDateString('vi-VN')}
                </p>
              </div>
              {!item.isCurrent ? (
                <button
                  type="button"
                  onClick={() => void revoke(item.id)}
                  disabled={busy !== null}
                  className="min-h-[44px] rounded-lg border border-slate-300 px-4 text-base font-semibold text-[#0f172a] hover:bg-slate-50 disabled:opacity-60"
                >
                  {busy === item.id ? 'Đang đăng xuất…' : 'Đăng xuất'}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      <button
        type="button"
        onClick={() => void logoutAll()}
        disabled={busy !== null}
        className="mt-4 min-h-[44px] rounded-lg border border-red-300 px-4 text-base font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
      >
        {busy === 'all' ? 'Đang đăng xuất…' : 'Đăng xuất khỏi mọi thiết bị'}
      </button>
    </Panel>
  );
}

function DeleteAccount() {
  const { user, authorized, setUser } = useSession();
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [pending, setPending] = useState(false);
  if (!user) return null;

  async function request() {
    setPending(true);
    try {
      setUser(await authorized<CurrentUser>('/me/deletion-request', { method: 'POST' }));
      setStatus({ tone: 'success', text: 'Đã ghi nhận yêu cầu. Bộ phận hỗ trợ sẽ liên hệ để xác nhận trước khi xóa.' });
      setConfirming(false);
    } catch (caught) {
      setStatus({ tone: 'error', text: messageOf(caught) });
    } finally {
      setPending(false);
    }
  }

  return (
    <Panel title="Xóa tài khoản" description="Yêu cầu được quản trị viên xử lý theo chính sách lưu trữ dữ liệu; tin đăng đang giao dịch có thể cần hoàn tất trước.">
      {status ? (
        <div className="mb-4">
          <Alert tone={status.tone}>{status.text}</Alert>
        </div>
      ) : null}
      {user.deletionRequestedAt ? (
        <p className="text-base text-slate-600">
          Đã gửi yêu cầu ngày {new Date(user.deletionRequestedAt).toLocaleDateString('vi-VN')}.
        </p>
      ) : confirming ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="w-full text-base text-slate-700">Bạn chắc chắn muốn gửi yêu cầu xóa tài khoản?</p>
          <button
            type="button"
            onClick={() => void request()}
            disabled={pending}
            className="min-h-[44px] rounded-lg bg-red-700 px-4 text-base font-semibold text-white hover:bg-red-800 disabled:opacity-60"
          >
            {pending ? 'Đang gửi…' : 'Gửi yêu cầu xóa'}
          </button>
          <button type="button" onClick={() => setConfirming(false)} className="min-h-[44px] px-4 text-base font-semibold text-slate-600">
            Hủy
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="min-h-[44px] rounded-lg border border-red-300 px-4 text-base font-semibold text-red-700 hover:bg-red-50"
        >
          Yêu cầu xóa tài khoản
        </button>
      )}
    </Panel>
  );
}
