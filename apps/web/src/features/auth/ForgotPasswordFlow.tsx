'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ApiError, phoneAuthApi } from './api';
import { AuthShell } from './components/AuthShell';
import { OtpInput } from './components/OtpInput';
import { ResendCountdown } from './components/ResendCountdown';
import { Alert, PasswordField, PasswordStrength, PhoneField, SubmitButton } from './components/fields';
import { passwordStrength, validateConfirm, validateNewPassword, validatePhone } from './validation';

type Step = 'phone' | 'reset' | 'done';

export function ForgotPasswordFlow() {
  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState('');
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
    const phoneProblem = validatePhone(phone);
    setErrors({ phone: phoneProblem });
    if (phoneProblem) return;
    const setBusy = step === 'phone' ? setPending : setResending;
    setBusy(true);
    setFormError(null);
    try {
      const issued = await phoneAuthApi.sendOtp(phone.trim(), 'RESET_PASSWORD');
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
      await phoneAuthApi.resetPassword(phone.trim(), code, password, confirm);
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
        step === 'phone'
          ? 'Nhập số điện thoại đã đăng ký. Nếu số có tài khoản, bạn sẽ nhận mã OTP qua SMS.'
          : step === 'reset'
            ? 'Nhập mã OTP và đặt mật khẩu mới.'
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

      {step === 'phone' ? (
        <form className="space-y-5" noValidate onSubmit={send}>
          <PhoneField label="Số điện thoại" value={phone} onChange={(event) => setPhone(event.target.value)} error={errors.phone} required />
          <SubmitButton pending={pending} pendingLabel="Đang gửi mã…">
            Gửi mã OTP
          </SubmitButton>
        </form>
      ) : null}

      {step === 'reset' ? (
        <form className="space-y-5" noValidate onSubmit={reset}>
          <p className="text-base text-slate-600">
            Mã đã được gửi tới <strong className="text-[#0f172a]">{phone.trim()}</strong> nếu số này có tài khoản.{' '}
            <button type="button" onClick={() => setStep('phone')} className="font-semibold text-[#b39264] hover:underline">
              Đổi số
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
          <Alert tone="success">Đã đặt mật khẩu mới. Mọi thiết bị đã bị đăng xuất để bảo vệ tài khoản.</Alert>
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
