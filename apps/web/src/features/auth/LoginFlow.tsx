'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { type AccessToken, ApiError, phoneAuthApi } from './api';
import { AuthShell } from './components/AuthShell';
import { Alert, Checkbox, PasswordField, PhoneField, SubmitButton } from './components/fields';
import { VerifyPhoneStep } from './components/VerifyPhoneStep';
import { useSession } from './session-context';
import { safeNextPath, validatePhone } from './validation';

type Mode = 'password' | 'otp';
/** Bước nhập mã: đăng nhập bằng OTP, hoặc kích hoạt tài khoản chưa xác minh số. */
type Verify = { purpose: 'LOGIN' | 'REGISTER'; resendAfter: number } | null;

export function LoginFlow() {
  const router = useRouter();
  const params = useSearchParams();
  const session = useSession();
  const next = safeNextPath(params.get('next'));

  const [mode, setMode] = useState<Mode>('password');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [unverified, setUnverified] = useState(false);
  const [pending, setPending] = useState(false);
  const [verify, setVerify] = useState<Verify>(null);

  useEffect(() => {
    if (session.status === 'authenticated') router.replace(next);
  }, [session.status, router, next]);

  async function finish(token: AccessToken) {
    await session.signIn(token);
    router.replace(next);
  }

  function switchMode(target: Mode) {
    setMode(target);
    setVerify(null);
    setFormError(null);
    setUnverified(false);
  }

  async function submitPassword(event: React.FormEvent) {
    event.preventDefault();
    const phoneProblem = validatePhone(phone);
    const passwordProblem = password ? null : 'Vui lòng nhập mật khẩu.';
    setPhoneError(phoneProblem);
    setPasswordError(passwordProblem);
    if (phoneProblem || passwordProblem) return;

    setPending(true);
    setFormError(null);
    setUnverified(false);
    try {
      await finish(await phoneAuthApi.login(phone.trim(), password, remember));
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'AUTH_PHONE_NOT_VERIFIED') setUnverified(true);
      setFormError(caught instanceof ApiError ? caught.message : 'Đã có lỗi xảy ra. Vui lòng thử lại.');
    } finally {
      setPending(false);
    }
  }

  async function requestCode(purpose: 'LOGIN' | 'REGISTER', event?: React.FormEvent) {
    event?.preventDefault();
    const phoneProblem = validatePhone(phone);
    setPhoneError(phoneProblem);
    if (phoneProblem) return;

    setPending(true);
    setFormError(null);
    try {
      const issued = await phoneAuthApi.sendOtp(phone.trim(), purpose);
      setVerify({ purpose, resendAfter: issued.resendAfterSeconds });
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'OTP_RESEND_TOO_SOON') {
        setVerify({ purpose, resendAfter: caught.retryAfterSeconds ?? 60 });
      } else {
        setFormError(caught instanceof ApiError ? caught.message : 'Không gửi được mã. Vui lòng thử lại.');
      }
    } finally {
      setPending(false);
    }
  }

  const tab = (target: Mode, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={mode === target}
      onClick={() => switchMode(target)}
      className={`min-h-[44px] flex-1 border-b-2 text-base font-semibold transition ${
        mode === target ? 'border-[#c5a880] text-[#0f172a]' : 'border-transparent text-slate-500 hover:text-[#0f172a]'
      }`}
    >
      {label}
    </button>
  );

  return (
    <AuthShell
      title="Đăng nhập"
      subtitle="Quản lý tin ký gửi và hồ sơ của bạn."
      footer={
        <>
          Chưa có tài khoản?{' '}
          <Link href="/dang-ky" className="font-semibold text-[#b39264] hover:underline">
            Đăng ký
          </Link>
        </>
      }
    >
      {verify ? (
        <>
          <VerifyPhoneStep
            phone={phone.trim()}
            purpose={verify.purpose}
            resendAfterSeconds={verify.resendAfter}
            submit={(code) =>
              verify.purpose === 'LOGIN'
                ? phoneAuthApi.loginWithOtp(phone.trim(), code, remember)
                : phoneAuthApi.verifyRegistration(phone.trim(), code, password)
            }
            onVerified={(token) => finish(token as AccessToken)}
            onChangePhone={() => setVerify(null)}
            submitLabel={verify.purpose === 'LOGIN' ? 'Đăng nhập' : 'Xác minh và đăng nhập'}
          />
        </>
      ) : (
        <>
          <div role="tablist" aria-label="Cách đăng nhập" className="mb-6 flex border-b border-slate-200">
            {tab('password', 'Mật khẩu')}
            {tab('otp', 'Mã OTP qua SMS')}
          </div>

          <form
            className="space-y-5"
            noValidate
            onSubmit={mode === 'password' ? submitPassword : (event) => void requestCode('LOGIN', event)}
          >
            {formError ? (
              <Alert>
                {formError}
                {unverified ? (
                  <button
                    type="button"
                    onClick={() => void requestCode('REGISTER')}
                    className="mt-2 block min-h-[44px] font-semibold text-[#0d1927] underline"
                  >
                    Gửi mã kích hoạt
                  </button>
                ) : null}
              </Alert>
            ) : null}
            <PhoneField
              label="Số điện thoại"
              value={phone}
              onChange={(event) => {
                setPhone(event.target.value);
                setPhoneError(null);
              }}
              error={phoneError}
              required
            />
            {mode === 'password' ? (
              <PasswordField
                label="Mật khẩu"
                autoComplete="current-password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setPasswordError(null);
                }}
                error={passwordError}
                required
              />
            ) : null}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Checkbox label="Ghi nhớ đăng nhập" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
              {mode === 'password' ? (
                <Link href="/quen-mat-khau" className="min-h-[44px] content-center text-base font-semibold text-[#b39264] hover:underline">
                  Quên mật khẩu?
                </Link>
              ) : null}
            </div>
            <SubmitButton pending={pending}>{mode === 'password' ? 'Đăng nhập' : 'Gửi mã OTP'}</SubmitButton>
            {!remember ? (
              <p className="text-sm text-slate-500">Bạn sẽ được đăng xuất khi đóng trình duyệt (tối đa 24 giờ).</p>
            ) : null}
          </form>
        </>
      )}
    </AuthShell>
  );
}
