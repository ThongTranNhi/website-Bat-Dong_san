'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { type AccessToken, ApiError, emailAuthApi, passwordAuthApi } from './api';
import { useAuthOptions } from './auth-options';
import { AuthShell } from './components/AuthShell';
import { Alert, Checkbox, PasswordField, SubmitButton, TextField } from './components/fields';
import { VerifyCodeStep } from './components/VerifyCodeStep';
import { useSession } from './session-context';
import { safeNextPath, validateEmail, validateIdentifier } from './validation';

type Mode = 'password' | 'otp';
/** Bước nhập mã email: đăng nhập bằng mã, hoặc kích hoạt tài khoản chưa xác minh email. */
type Verify = { purpose: 'LOGIN' | 'REGISTER'; email: string; resendAfter: number } | null;

const FALLBACK_ERROR = 'Đã có lỗi xảy ra. Vui lòng thử lại.';
/** Khi không có đăng nhập bằng mã email, không gợi ý cách đó. */
const INVALID_CREDENTIALS_NO_CODE =
  'Email / số điện thoại hoặc mật khẩu không đúng. Sau 5 lần sai, đăng nhập bằng mật khẩu bị tạm khóa 15 phút.';

export function LoginFlow() {
  const router = useRouter();
  const params = useSearchParams();
  const session = useSession();
  const next = safeNextPath(params.get('next'));
  const options = useAuthOptions();
  /** Đăng nhập / kích hoạt / khôi phục bằng mã email chỉ hiện khi API có nhà cung cấp email (không phải Demo). */
  const codeSignIn = options?.emailCodeSignIn === true;

  const [mode, setMode] = useState<Mode>('password');
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  /** Email của tài khoản chưa kích hoạt (đăng nhập bằng email + mật khẩu đúng): cho gửi mã kích hoạt. */
  const [activationEmail, setActivationEmail] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [verify, setVerify] = useState<Verify>(null);

  useEffect(() => {
    if (session.status === 'authenticated') router.replace(next);
  }, [session.status, router, next]);

  useEffect(() => {
    // Cấu hình vừa tải cho biết không có đăng nhập bằng mã: quay về tab mật khẩu.
    if (options && !options.emailCodeSignIn) {
      setMode('password');
      setVerify(null);
    }
  }, [options]);

  async function finish(token: AccessToken) {
    await session.signIn(token);
    router.replace(next);
  }

  function switchMode(target: Mode) {
    setMode(target);
    setVerify(null);
    setFormError(null);
    setFieldError(null);
    setActivationEmail(null);
    // Chuyển sang tab mã email: điền sẵn nếu ô đăng nhập đang là email.
    if (target === 'otp' && !email && identifier.includes('@')) setEmail(identifier.trim());
  }

  async function submitPassword(event: React.FormEvent) {
    event.preventDefault();
    const identifierProblem = validateIdentifier(identifier);
    const passwordProblem = password ? null : 'Vui lòng nhập mật khẩu.';
    setFieldError(identifierProblem);
    setPasswordError(passwordProblem);
    if (identifierProblem || passwordProblem) return;

    setPending(true);
    setFormError(null);
    setActivationEmail(null);
    try {
      await finish(await passwordAuthApi.login(identifier.trim(), password, remember));
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'AUTH_INVALID_CREDENTIALS' && !codeSignIn) {
        setFormError(INVALID_CREDENTIALS_NO_CODE);
      } else if (caught instanceof ApiError && caught.code === 'AUTH_EMAIL_NOT_VERIFIED' && !codeSignIn) {
        setFormError('Tài khoản chưa được kích hoạt. Vui lòng đăng ký lại hoặc liên hệ hotline 028 7302 3456.');
      } else if (caught instanceof ApiError && caught.code === 'AUTH_EMAIL_NOT_VERIFIED') {
        if (identifier.includes('@')) {
          setActivationEmail(identifier.trim());
          setFormError(caught.message);
        } else {
          setFormError('Tài khoản chưa được kích hoạt. Hãy đăng nhập bằng email đã đăng ký để nhận mã kích hoạt.');
        }
      } else {
        setFormError(caught instanceof ApiError ? caught.message : FALLBACK_ERROR);
      }
    } finally {
      setPending(false);
    }
  }

  /** Gửi mã tới email: đăng nhập bằng mã (LOGIN) hoặc kích hoạt tài khoản (REGISTER). */
  async function requestCode(purpose: 'LOGIN' | 'REGISTER', target: string, event?: React.FormEvent) {
    event?.preventDefault();
    if (purpose === 'LOGIN') {
      const problem = validateEmail(target);
      setFieldError(problem);
      if (problem) return;
    }
    setPending(true);
    setFormError(null);
    try {
      const issued = await emailAuthApi.sendOtp(target.trim(), purpose);
      setVerify({ purpose, email: target.trim(), resendAfter: issued.resendAfterSeconds });
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'OTP_RESEND_TOO_SOON') {
        setVerify({ purpose, email: target.trim(), resendAfter: caught.retryAfterSeconds ?? 60 });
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
      className={`min-h-[48px] flex-1 border-b-2 text-base font-semibold transition ${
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
          <Link href={next === '/tai-khoan' ? '/dang-ky' : `/dang-ky?next=${encodeURIComponent(next)}`} className="font-semibold text-[#b39264] hover:underline">
            Đăng ký
          </Link>
        </>
      }
    >
      {verify ? (
        <VerifyCodeStep
          destination={verify.email}
          resendAfterSeconds={verify.resendAfter}
          resend={() => emailAuthApi.sendOtp(verify.email, verify.purpose)}
          submit={(code) =>
            verify.purpose === 'LOGIN'
              ? emailAuthApi.loginWithOtp(verify.email, code, remember)
              : emailAuthApi.verifyRegistration(verify.email, code, password)
          }
          onVerified={(token) => finish(token as AccessToken)}
          onChangeDestination={() => setVerify(null)}
          changeLabel={verify.purpose === 'LOGIN' ? 'Đổi email' : 'Quay lại'}
          submitLabel={verify.purpose === 'LOGIN' ? 'Đăng nhập' : 'Kích hoạt và đăng nhập'}
        />
      ) : (
        <>
          {codeSignIn ? (
            <div role="tablist" aria-label="Cách đăng nhập" className="mb-6 flex border-b border-slate-200">
              {tab('password', 'Mật khẩu')}
              {tab('otp', 'Mã qua email')}
            </div>
          ) : null}

          <form
            className="space-y-5"
            noValidate
            onSubmit={mode === 'password' ? submitPassword : (event) => void requestCode('LOGIN', email, event)}
          >
            {formError ? (
              <Alert>
                {formError}
                {activationEmail ? (
                  <button
                    type="button"
                    onClick={() => void requestCode('REGISTER', activationEmail)}
                    className="mt-2 block min-h-[44px] font-semibold text-[#0d1927] underline"
                  >
                    Gửi mã kích hoạt tới email
                  </button>
                ) : null}
              </Alert>
            ) : null}
            {mode === 'password' ? (
              <>
                <TextField
                  label="Email hoặc số điện thoại"
                  autoComplete="username"
                  placeholder="ten@gmail.com hoặc 0912 345 678"
                  value={identifier}
                  onChange={(event) => {
                    setIdentifier(event.target.value);
                    setFieldError(null);
                  }}
                  error={fieldError}
                  maxLength={254}
                  required
                />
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
              </>
            ) : (
              <TextField
                label="Email"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="ten@gmail.com"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setFieldError(null);
                }}
                error={fieldError}
                hint="Chúng tôi sẽ gửi mã đăng nhập 6 chữ số tới email đã xác minh của bạn."
                maxLength={254}
                required
              />
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Checkbox label="Ghi nhớ đăng nhập" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
              {mode === 'password' && codeSignIn ? (
                <Link href="/quen-mat-khau" className="min-h-[44px] content-center text-base font-semibold text-[#b39264] hover:underline">
                  Quên mật khẩu?
                </Link>
              ) : null}
            </div>
            <SubmitButton pending={pending} pendingLabel={mode === 'password' ? 'Đang đăng nhập…' : 'Đang gửi mã…'}>
              {mode === 'password' ? 'Đăng nhập' : 'Gửi mã đăng nhập'}
            </SubmitButton>
            {!remember ? (
              <p className="text-sm text-slate-500">Bạn sẽ được đăng xuất khi đóng trình duyệt (tối đa 24 giờ).</p>
            ) : null}
          </form>
        </>
      )}
    </AuthShell>
  );
}
