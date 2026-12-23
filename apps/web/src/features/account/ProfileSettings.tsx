'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ApiError, type CurrentUser, demoStepsDone, type OtpIssued, SMS_ENABLED } from '../auth/api';
import { useAuthOptions } from '../auth/auth-options';
import { Alert, PasswordField, PhoneField, SubmitButton, TextField } from '../auth/components/fields';
import { OtpInput } from '../auth/components/OtpInput';
import { ResendCountdown } from '../auth/components/ResendCountdown';
import { useSession } from '../auth/session-context';
import { validateEmail, validateFullName, validatePhone } from '../auth/validation';
import { Panel } from './AccountShell';
import { DemoBadge } from './demo-verification';

const STATUS_LABELS: Record<CurrentUser['status'], string> = {
  PENDING_VERIFICATION: 'Chờ kích hoạt',
  ACTIVE: 'Đang hoạt động',
  SUSPENDED: 'Tạm khóa',
  DISABLED: 'Ngừng hoạt động',
};

function messageOf(caught: unknown): string {
  return caught instanceof ApiError ? caught.message : 'Đã có lỗi xảy ra. Vui lòng thử lại.';
}

export function ProfileSettings() {
  const { user, authorized, setUser } = useSession();
  const options = useAuthOptions();
  if (!user || !options) return null;
  // Business Demo: không có nhà cung cấp email nên ẩn các thao tác cần mã gửi qua email (đổi / xác minh email).
  const demo = options.demoMode;
  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl text-[#0f172a] sm:text-4xl">Hồ sơ cá nhân</h1>
      <AccountSummary user={user} demo={demo} />
      <ProfileForm user={user} demo={demo} save={(body) => authorized<CurrentUser>('/me/profile', { method: 'PATCH', body })} onSaved={setUser} />
      {demo ? null : (
      <ChangeEmail
        current={user.email}
        request={(email, currentPassword) =>
          authorized<OtpIssued>('/me/email/change/otp', { method: 'POST', body: { email, currentPassword } })
        }
        confirm={(email, code) => authorized<CurrentUser>('/me/email/change', { method: 'POST', body: { email, code } })}
        onChanged={setUser}
      />
      )}
      {!demo && user.email && !user.emailVerifiedAt ? (
        <VerifyEmail
          email={user.email}
          request={() => authorized<OtpIssued>('/me/email/otp', { method: 'POST' })}
          confirm={(code) => authorized<CurrentUser>('/me/email/verify', { method: 'POST', body: { code } })}
          onVerified={setUser}
        />
      ) : null}
      {SMS_ENABLED ? (
        <ChangePhone
          current={user.phone}
          request={(phone) => authorized<OtpIssued>('/me/phone/otp', { method: 'POST', body: { phone } })}
          confirm={(phone, code) => authorized<CurrentUser>('/me/phone', { method: 'POST', body: { phone, code } })}
          onChanged={setUser}
        />
      ) : (
        <Panel title="Số điện thoại liên hệ" description="Chỉ Asteria dùng để liên hệ, không hiển thị trên tin đăng công khai.">
          <p className="text-base text-[#0f172a]">{user.phone ?? 'Chưa có số điện thoại.'}</p>
        </Panel>
      )}
    </div>
  );
}

/** Thông tin tài khoản chỉ đọc: avatar, ngày tạo, trạng thái và trạng thái xác minh minh họa. */
function AccountSummary({ user, demo }: { user: CurrentUser; demo: boolean }) {
  const done = demoStepsDone(user);
  return (
    <Panel title="Thông tin tài khoản">
      <div className="flex flex-wrap items-center gap-5">
        <span
          className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-[#0d1927] font-serif text-4xl text-[#c5a880]"
          aria-hidden="true"
        >
          {user.displayName.trim().charAt(0).toUpperCase() || 'A'}
        </span>
        <div className="min-w-0">
          <p className="break-words text-xl font-semibold text-[#0f172a]">{user.displayName}</p>
          <p className="break-all text-base text-slate-600">{user.email ?? user.phone}</p>
        </div>
      </div>
      <dl className="mt-6 grid gap-4 sm:grid-cols-3">
        <div>
          <dt className="text-sm text-slate-500">Ngày tạo tài khoản</dt>
          <dd className="text-base font-semibold text-[#0f172a]">{new Date(user.createdAt).toLocaleDateString('vi-VN')}</dd>
        </div>
        <div>
          <dt className="text-sm text-slate-500">Trạng thái</dt>
          <dd className="text-base font-semibold text-[#0f172a]">{STATUS_LABELS[user.status]}</dd>
        </div>
        {demo ? (
          <div>
            <dt className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
              Xác minh <DemoBadge />
            </dt>
            <dd className="text-base font-semibold text-[#0f172a]">
              {done}/2 bước ·{' '}
              <Link href="/tai-khoan/xac-minh" className="text-[#b39264] hover:underline">
                {done === 2 ? 'Xem chi tiết' : 'Xác minh ngay'}
              </Link>
            </dd>
          </div>
        ) : null}
      </dl>
    </Panel>
  );
}

function ProfileForm({
  user,
  demo,
  save,
  onSaved,
}: {
  user: CurrentUser;
  demo: boolean;
  save: (body: { fullName: string }) => Promise<CurrentUser>;
  onSaved: (user: CurrentUser) => void;
}) {
  const [fullName, setFullName] = useState(user.displayName);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [status, setStatus] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const found = { fullName: validateFullName(fullName) };
    setErrors(found);
    if (found.fullName) return;
    setPending(true);
    setStatus(null);
    try {
      onSaved(await save({ fullName: fullName.trim() }));
      setStatus({ tone: 'success', text: 'Đã lưu hồ sơ.' });
    } catch (caught) {
      setStatus({ tone: 'error', text: messageOf(caught) });
    } finally {
      setPending(false);
    }
  }

  return (
    <Panel title="Thông tin liên hệ" description="Thông tin này chỉ Asteria thấy, không hiển thị trên tin đăng công khai.">
      <form className="max-w-lg space-y-5" noValidate onSubmit={submit}>
        {status ? <Alert tone={status.tone}>{status.text}</Alert> : null}
        <TextField label="Họ và tên" autoComplete="name" value={fullName} onChange={(event) => setFullName(event.target.value)} error={errors.fullName} maxLength={100} />
        <div>
          <p className="mb-2 block text-sm font-semibold text-[#0f172a]">Email</p>
          <p className="break-all text-base text-[#0f172a]">{user.email ?? 'Chưa có email'}</p>
          <p className="mt-1 text-sm text-[#475569]">
            {demo
              ? 'Dùng để đăng nhập. Đổi email chưa áp dụng trong bản Demo.'
              : user.email && user.emailVerifiedAt
              ? 'Đã xác minh. Dùng để đăng nhập bằng mã và lấy lại mật khẩu.'
              : user.email
                ? 'Chưa xác minh: hãy xác minh ở mục bên dưới để đăng nhập và lấy lại mật khẩu bằng email.'
                : 'Thêm email ở mục bên dưới để đăng nhập bằng mã và lấy lại mật khẩu.'}
          </p>
        </div>
        <div className="sm:w-48">
          <SubmitButton pending={pending}>Lưu thay đổi</SubmitButton>
        </div>
      </form>
    </Panel>
  );
}

/**
 * Đổi hoặc thêm email, hai bước: (1) email mới + mật khẩu hiện tại → mã gửi tới email MỚI; (2) nhập mã.
 * Email mới chỉ được gắn vào tài khoản sau khi nhập đúng mã; email cũ (nếu đã xác minh) nhận thông báo.
 */
function ChangeEmail({
  current,
  request,
  confirm,
  onChanged,
}: {
  current: string | null;
  request: (email: string, currentPassword: string) => Promise<OtpIssued>;
  confirm: (email: string, code: string) => Promise<CurrentUser>;
  onChanged: (user: CurrentUser) => void;
}) {
  const [email, setEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [status, setStatus] = useState<{ tone: 'error' | 'success' | 'info'; text: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [cooldown, setCooldown] = useState(60);
  const [restartKey, setRestartKey] = useState(0);

  async function send(event?: React.FormEvent) {
    event?.preventDefault();
    const found = {
      email: validateEmail(email),
      currentPassword: currentPassword ? null : 'Vui lòng nhập mật khẩu hiện tại.',
    };
    setErrors(found);
    if (found.email || found.currentPassword) return;
    setPending(true);
    setStatus(null);
    try {
      const issued = await request(email.trim(), currentPassword);
      setCooldown(issued.resendAfterSeconds);
      setRestartKey((key) => key + 1);
      setSent(true);
      setCode('');
      setStatus({ tone: 'info', text: `Nếu email ${email.trim()} dùng được, mã 6 chữ số sẽ được gửi tới đó trong ít phút. Mã có hiệu lực 5 phút.` });
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'AUTH_CURRENT_PASSWORD_INVALID') {
        setErrors({ currentPassword: messageOf(caught) });
      } else {
        if (caught instanceof ApiError && caught.code === 'OTP_RESEND_TOO_SOON') {
          setCooldown(caught.retryAfterSeconds ?? 60);
          setRestartKey((key) => key + 1);
          setSent(true);
        }
        setStatus({ tone: 'error', text: messageOf(caught) });
      }
    } finally {
      setPending(false);
    }
  }

  async function submit(value = code) {
    if (value.length !== 6) {
      setErrors({ code: 'Vui lòng nhập đủ 6 chữ số.' });
      return;
    }
    setPending(true);
    setErrors({});
    setStatus(null);
    try {
      onChanged(await confirm(email.trim(), value));
      setSent(false);
      setEmail('');
      setCurrentPassword('');
      setCode('');
      setStatus({ tone: 'success', text: current ? 'Đã đổi email. Email cũ đã nhận thông báo.' : 'Đã thêm và xác minh email.' });
    } catch (caught) {
      setCode('');
      setStatus({ tone: 'error', text: messageOf(caught) });
    } finally {
      setPending(false);
    }
  }

  function restart() {
    setSent(false);
    setCode('');
    setStatus(null);
  }

  return (
    <Panel
      title={current ? 'Đổi email' : 'Thêm email'}
      description="Mã xác nhận được gửi tới email mới. Email chỉ thay đổi sau khi bạn nhập đúng mã."
    >
      <div className="max-w-lg space-y-5">
        {status ? <Alert tone={status.tone}>{status.text}</Alert> : null}
        {!sent ? (
          <form className="space-y-5" noValidate onSubmit={(event) => void send(event)}>
            <TextField
              label="Email mới"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              error={errors.email}
              maxLength={254}
            />
            <PasswordField
              label="Mật khẩu hiện tại"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              error={errors.currentPassword}
              hint="Để bảo vệ tài khoản, đổi email cần nhập mật khẩu."
            />
            <div className="sm:w-56">
              <SubmitButton pending={pending}>Gửi mã tới email mới</SubmitButton>
            </div>
          </form>
        ) : (
          <form
            className="space-y-5"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <OtpInput
              value={code}
              onChange={setCode}
              onComplete={(value) => void submit(value)}
              error={errors.code}
              disabled={pending}
              label={`Mã gửi tới ${email.trim()}`}
            />
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="sm:w-48">
                <SubmitButton pending={pending}>{current ? 'Đổi email' : 'Thêm email'}</SubmitButton>
              </div>
              <button type="button" onClick={restart} className="min-h-[44px] text-left text-base font-semibold text-[#0d1927] underline underline-offset-4">
                Nhập email khác
              </button>
            </div>
            <ResendCountdown seconds={cooldown} restartKey={restartKey} onResend={() => void send()} pending={pending} />
          </form>
        )}
      </div>
    </Panel>
  );
}

/**
 * Xác minh email cho tài khoản cũ (đăng ký bằng số điện thoại) hoặc sau khi đổi email:
 * gửi mã 6 chữ số tới email hiện tại rồi nhập mã.
 */
function VerifyEmail({
  email,
  request,
  confirm,
  onVerified,
}: {
  email: string;
  request: () => Promise<OtpIssued>;
  confirm: (code: string) => Promise<CurrentUser>;
  onVerified: (user: CurrentUser) => void;
}) {
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<{ tone: 'error' | 'success' | 'info'; text: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [cooldown, setCooldown] = useState(60);
  const [restartKey, setRestartKey] = useState(0);

  async function send() {
    setPending(true);
    setStatus(null);
    try {
      const issued = await request();
      setCooldown(issued.resendAfterSeconds);
      setRestartKey((key) => key + 1);
      setSent(true);
      setCode('');
      setStatus({ tone: 'info', text: `Đã gửi mã tới ${email}. Mã có hiệu lực 5 phút.` });
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'OTP_RESEND_TOO_SOON') {
        setCooldown(caught.retryAfterSeconds ?? 60);
        setRestartKey((key) => key + 1);
        setSent(true);
      }
      setStatus({ tone: 'error', text: messageOf(caught) });
    } finally {
      setPending(false);
    }
  }

  async function submit(value = code) {
    if (value.length !== 6) {
      setError('Vui lòng nhập đủ 6 chữ số.');
      return;
    }
    setPending(true);
    setError(null);
    setStatus(null);
    try {
      onVerified(await confirm(value));
    } catch (caught) {
      setCode('');
      setStatus({ tone: 'error', text: messageOf(caught) });
    } finally {
      setPending(false);
    }
  }

  return (
    <Panel title="Xác minh email" description={`Email ${email} chưa được xác minh.`}>
      <div className="max-w-lg space-y-5">
        {status ? <Alert tone={status.tone}>{status.text}</Alert> : null}
        {!sent ? (
          <div className="sm:w-56">
            <button
              type="button"
              onClick={() => void send()}
              disabled={pending}
              className="flex min-h-[48px] w-full items-center justify-center rounded-lg bg-[#0d1927] px-6 text-base font-semibold text-white hover:bg-[#142232] disabled:opacity-60"
            >
              {pending ? 'Đang gửi mã…' : 'Gửi mã xác minh'}
            </button>
          </div>
        ) : (
          <form
            className="space-y-5"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <OtpInput value={code} onChange={setCode} onComplete={(value) => void submit(value)} error={error} disabled={pending} label={`Mã gửi tới ${email}`} />
            <div className="sm:w-48">
              <SubmitButton pending={pending}>Xác minh email</SubmitButton>
            </div>
            <ResendCountdown seconds={cooldown} restartKey={restartKey} onResend={() => void send()} pending={pending} />
          </form>
        )}
      </div>
    </Panel>
  );
}

function ChangePhone({
  current,
  request,
  confirm,
  onChanged,
}: {
  current: string | null;
  request: (phone: string) => Promise<OtpIssued>;
  confirm: (phone: string, code: string) => Promise<CurrentUser>;
  onChanged: (user: CurrentUser) => void;
}) {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<{ tone: 'error' | 'success' | 'info'; text: string } | null>(null);
  const [pending, setPending] = useState(false);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    const problem = validatePhone(phone);
    setError(problem);
    if (problem) return;
    setPending(true);
    setStatus(null);
    try {
      await request(phone.trim());
      setSent(true);
      setStatus({ tone: 'info', text: 'Nếu số này dùng được, mã OTP sẽ được gửi tới số mới.' });
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'OTP_RESEND_TOO_SOON') setSent(true);
      setStatus({ tone: 'error', text: messageOf(caught) });
    } finally {
      setPending(false);
    }
  }

  async function submitCode(event: React.FormEvent) {
    event.preventDefault();
    if (code.length !== 6) {
      setError('Vui lòng nhập đủ 6 chữ số.');
      return;
    }
    setPending(true);
    setStatus(null);
    try {
      onChanged(await confirm(phone.trim(), code));
      setSent(false);
      setPhone('');
      setCode('');
      setError(null);
      setStatus({ tone: 'success', text: 'Đã đổi số điện thoại. Hãy dùng số mới khi đăng nhập.' });
    } catch (caught) {
      setCode('');
      setStatus({ tone: 'error', text: messageOf(caught) });
    } finally {
      setPending(false);
    }
  }

  return (
    <Panel title="Số điện thoại đăng nhập" description={current ? `Số hiện tại: ${current}` : 'Tài khoản chưa có số điện thoại.'}>
      <div className="max-w-lg space-y-5">
        {status ? <Alert tone={status.tone}>{status.text}</Alert> : null}
        {!sent ? (
          <form className="space-y-5" noValidate onSubmit={send}>
            <PhoneField label="Số điện thoại mới" value={phone} onChange={(event) => setPhone(event.target.value)} error={error} />
            <div className="sm:w-48">
              <SubmitButton pending={pending}>Gửi mã OTP</SubmitButton>
            </div>
          </form>
        ) : (
          <form className="space-y-5" noValidate onSubmit={submitCode}>
            <OtpInput value={code} onChange={setCode} error={error} label={`Mã gửi tới ${phone.trim()}`} />
            <div className="flex flex-wrap gap-3">
              <div className="w-full sm:w-48">
                <SubmitButton pending={pending}>Xác nhận đổi số</SubmitButton>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSent(false);
                  setCode('');
                  setStatus(null);
                }}
                className="min-h-[48px] px-4 text-base font-semibold text-slate-600 hover:text-[#0f172a]"
              >
                Hủy
              </button>
            </div>
          </form>
        )}
      </div>
    </Panel>
  );
}
