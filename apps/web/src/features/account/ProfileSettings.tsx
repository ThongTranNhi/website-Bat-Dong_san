'use client';

import { useState } from 'react';
import { ApiError, type CurrentUser, type OtpIssued } from '../auth/api';
import { Alert, PhoneField, SubmitButton, TextField } from '../auth/components/fields';
import { OtpInput } from '../auth/components/OtpInput';
import { useSession } from '../auth/session-context';
import { validateFullName, validateOptionalEmail, validatePhone } from '../auth/validation';
import { Panel } from './AccountShell';

function messageOf(caught: unknown): string {
  return caught instanceof ApiError ? caught.message : 'Đã có lỗi xảy ra. Vui lòng thử lại.';
}

export function ProfileSettings() {
  const { user, authorized, setUser } = useSession();
  if (!user) return null;
  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl text-[#0f172a] sm:text-4xl">Hồ sơ cá nhân</h1>
      <ProfileForm user={user} save={(body) => authorized<CurrentUser>('/me/profile', { method: 'PATCH', body })} onSaved={setUser} />
      <ChangePhone
        current={user.phone}
        request={(phone) => authorized<OtpIssued>('/me/phone/otp', { method: 'POST', body: { phone } })}
        confirm={(phone, code) => authorized<CurrentUser>('/me/phone', { method: 'POST', body: { phone, code } })}
        onChanged={setUser}
      />
    </div>
  );
}

function ProfileForm({
  user,
  save,
  onSaved,
}: {
  user: CurrentUser;
  save: (body: { fullName: string; email: string }) => Promise<CurrentUser>;
  onSaved: (user: CurrentUser) => void;
}) {
  const [fullName, setFullName] = useState(user.displayName);
  const [email, setEmail] = useState(user.email ?? '');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [status, setStatus] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const found = { fullName: validateFullName(fullName), email: validateOptionalEmail(email) };
    setErrors(found);
    if (found.fullName || found.email) return;
    setPending(true);
    setStatus(null);
    try {
      onSaved(await save({ fullName: fullName.trim(), email: email.trim() }));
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
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={errors.email}
          maxLength={254}
          hint={user.email && !user.emailVerifiedAt ? 'Email chưa xác minh.' : 'Để trống nếu không muốn dùng email.'}
        />
        <div className="sm:w-48">
          <SubmitButton pending={pending}>Lưu thay đổi</SubmitButton>
        </div>
      </form>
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
