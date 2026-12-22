import { type FormEvent, useState } from 'react';
import { ApiError } from '../lib/api';
import { useSession } from '../lib/session';

export function LoginPage({ forbiddenName }: { forbiddenName?: string }) {
  const { login, logout } = useSession();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await login(identifier.trim(), password);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Đã có lỗi xảy ra.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <form className="card login-card" onSubmit={submit} noValidate>
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">A</span>
          <span>
            Asteria Property
            <small>Trang quản trị nội bộ</small>
          </span>
        </div>
        {forbiddenName ? (
          <div className="alert alert-warning" role="alert">
            Tài khoản {forbiddenName} không có quyền vào trang quản trị.{' '}
            <button type="button" className="link" onClick={() => void logout()}>
              Đăng nhập tài khoản khác
            </button>
          </div>
        ) : null}
        <label className="field">
          <span>Email hoặc số điện thoại</span>
          <input autoComplete="username" value={identifier} onChange={(event) => setIdentifier(event.target.value)} required />
        </label>
        <label className="field">
          <span>Mật khẩu</span>
          <input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        </label>
        {error ? (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        ) : null}
        <button type="submit" className="btn btn-primary btn-block" disabled={busy || !identifier.trim() || !password}>
          {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </button>
        <p className="muted small">Chỉ dành cho nhân viên Asteria Property. Mọi thao tác được ghi nhật ký.</p>
      </form>
    </div>
  );
}
