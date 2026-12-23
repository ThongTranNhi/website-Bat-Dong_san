'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ApiError, emailAuthApi } from './api';
import { useAuthOptions } from './auth-options';
import { AuthShell } from './components/AuthShell';
import { OtpInput } from './components/OtpInput';
import { ResendCountdown } from './components/ResendCountdown';
import { Alert, PasswordField, PasswordStrength, SubmitButton, TextField } from './components/fields';
import { passwordStrength, validateConfirm, validateEmail, validateNewPassword } from './validation';

type Step = 'email' | 'reset' | 'done';

/**
 * Quên mật khẩu: email → mã 6 chữ số qua email → mật khẩu mới. Phản hồi giống nhau dù email có tài khoản hay không,
 * nên giao diện luôn chuyển sang bước nhập mã.
 */
export function ForgotPasswordFlow() {
  const options = useAuthOptions();
  if (options === null) {
    return (
      <AuthShell title="Quên mật khẩu" subtitle="Đang tải…">
        <p className="text-base text-slate-500" role="status">
          Đang tải…
        </p>
      </AuthShell>
    );
  }
  if (!options.emailCodeSignIn) return <ResetUnavailable />;
  return <ResetByEmailCode />;
}

/** Chưa có nhà cung cấp email (Business Demo): không gửi được mã khôi phục. */
function ResetUnavailable() {
  return (
    <AuthShell
      title="Quên mật khẩu"
      subtitle="Khôi phục mật khẩu qua email chưa áp dụng trong bản Demo."
      footer={
        <Link href="/dang-nhap" className="font-semibold text-[#b39264] hover:underline">
          ← Quay lại đăng nhập
        </Link>
      }
    >
      <div className="space-y-4 text-base text-slate-700">
        <Alert tone="info">
          Nếu bạn quên mật khẩu, vui lòng gọi hotline <a href="tel:02873023456" className="font-semibold underline">028 7302 3456</a> để
          được hỗ trợ.
        </Alert>
        <p>Khi đã đăng nhập, bạn có thể đổi mật khẩu trong mục Tài khoản → Bảo mật (cần mật khẩu hiện tại).</p>
      </div>
    </AuthShell>
  );
}

function ResetByEmailCode() {
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(60);
  const [restartKey, setRestartKey] = useState(0);

  async function send(event?: React.FormEvent) {
    event?.preventDefault();
    const emailProblem = validateEmail(email);
    setErrors({ email: emailProblem });
    if (emailProblem) return;
    const setBusy = step === 'email' ? setPending : setResending;
    setBusy(true);
    setFormError(null);
    try {
      const issued = await emailAuthApi.sendOtp(email.trim(), 'RESET_PASSWORD');
      setCooldown(issued.resendAfterSeconds);
      setRestartKey((key) => key + 1);
      setStep('reset');
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'OTP_RESEND_TOO_SOON') {
        setCooldown(caught.retryAfterSeconds ?? 60);
        setRestartKey((key) => key + 1);
        setStep('reset');
      } else {
        setFormError(caught instanceof ApiError ? caught.message : 'Không gửi được mã. Vui lòng thử lại.');
      }
    } finally {
      setBusy(false);
    }
  }

  async function reset(event: React.FormEvent) {
    event.preventDefault();
    const found = {
      code: code.length === 6 ? null : 'Vui lòng nhập đủ 6 chữ số.',
      password: validateNewPassword(password),
      confirm: validateConfirm(password, confirm),
    };
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;

    setPending(true);
    setFormError(null);
    try {
      await emailAuthApi.resetPassword(email.trim(), code, password, confirm);
      setStep('done');
    } catch (caught) {
      setFormError(caught instanceof ApiError ? caught.message : 'Đã có lỗi xảy ra. Vui lòng thử lại.');
      if (caught instanceof ApiError && caught.code === 'OTP_INVALID') setCode('');
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthShell
      title="Quên mật khẩu"
      subtitle={
        step === 'email'
          ? 'Nhập email đã đăng ký. Nếu email có tài khoản, bạn sẽ nhận mã 6 chữ số để đặt lại mật khẩu.'
          : step === 'reset'
            ? 'Nhập mã trong email và đặt mật khẩu mới.'
            : undefined
      }
      footer={
        <Link href="/dang-nhap" className="font-semibold text-[#b39264] hover:underline">
          ← Quay lại đăng nhập
        </Link>
      }
    >
      {formError ? (
        <div className="mb-5">
          <Alert>{formError}</Alert>
        </div>
      ) : null}

      {step === 'email' ? (
        <form className="space-y-5" noValidate onSubmit={send}>
          <TextField
            label="Email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="ten@gmail.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            error={errors.email}
            maxLength={254}
            required
          />
          <SubmitButton pending={pending} pendingLabel="Đang gửi mã…">
            Gửi mã đặt lại mật khẩu
          </SubmitButton>
        </form>
      ) : null}

      {step === 'reset' ? (
        <form className="space-y-5" noValidate onSubmit={reset}>
          <p className="text-base text-slate-600">
            Nếu <strong className="break-all text-[#0f172a]">{email.trim()}</strong> có tài khoản, mã 6 chữ số đã được gửi tới
            email này (hiệu lực 5 phút; hãy xem cả thư mục Spam).{' '}
            <button type="button" onClick={() => setStep('email')} className="min-h-[44px] font-semibold text-[#b39264] hover:underline">
              Đổi email
            </button>
          </p>
          <OtpInput value={code} onChange={setCode} error={errors.code} />
          <div>
            <PasswordField label="Mật khẩu mới" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} error={errors.password} hint="Tối thiểu 10 ký tự." />
            {password ? <PasswordStrength score={passwordStrength(password)} /> : null}
          </div>
          <PasswordField label="Nhập lại mật khẩu mới" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} error={errors.confirm} />
          <SubmitButton pending={pending}>Đặt mật khẩu mới</SubmitButton>
          <div className="text-center">
            <ResendCountdown seconds={cooldown} restartKey={restartKey} onResend={() => void send()} pending={resending} />
          </div>
        </form>
      ) : null}

      {step === 'done' ? (
        <div className="space-y-6">
          <Alert tone="success">
            Đã đặt mật khẩu mới. Mọi thiết bị đã bị đăng xuất để bảo vệ tài khoản. Chúng tôi đã gửi email thông báo việc đổi mật khẩu.
          </Alert>
          <Link
            href="/dang-nhap"
            className="flex min-h-[48px] w-full items-center justify-center rounded-lg bg-[#0d1927] px-6 text-base font-semibold text-white hover:bg-[#142232]"
          >
            Đăng nhập
          </Link>
        </div>
      ) : null}
    </AuthShell>
  );
}
