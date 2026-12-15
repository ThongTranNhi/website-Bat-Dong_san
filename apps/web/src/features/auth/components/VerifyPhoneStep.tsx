'use client';

import { useState } from 'react';
import { type AccessToken, ApiError, type OtpPurpose, phoneAuthApi } from '../api';
import { OtpInput } from './OtpInput';
import { ResendCountdown } from './ResendCountdown';
import { Alert, SubmitButton } from './fields';

/** Bước nhập OTP dùng chung: hiển thị số đã che, đếm ngược gửi lại, tự gửi khi đủ 6 số. */
export function VerifyPhoneStep({
  phone,
  purpose,
  resendAfterSeconds,
  submit,
  onVerified,
  onChangePhone,
  submitLabel = 'Xác minh',
}: {
  phone: string;
  purpose: OtpPurpose;
  resendAfterSeconds: number;
  submit: (code: string) => Promise<AccessToken | void>;
  onVerified: (result: AccessToken | void) => void | Promise<void>;
  onChangePhone?: () => void;
  submitLabel?: string;
}) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [resending, setResending] = useState(false);
  const [restartKey, setRestartKey] = useState(0);
  const [cooldown, setCooldown] = useState(resendAfterSeconds);
  const [notice, setNotice] = useState<string | null>(null);

  async function verify(value = code) {
    if (value.length !== 6) {
      setError('Vui lòng nhập đủ 6 chữ số.');
      return;
    }
    setPending(true);
    setError(null);
    try {
      await onVerified(await submit(value));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Đã có lỗi xảy ra. Vui lòng thử lại.');
      setCode('');
    } finally {
      setPending(false);
    }
  }

  async function resend() {
    setResending(true);
    setError(null);
    setNotice(null);
    try {
      const issued = await phoneAuthApi.sendOtp(phone, purpose);
      setCooldown(issued.resendAfterSeconds);
      setRestartKey((key) => key + 1);
      setNotice('Đã gửi mã mới. Mã cũ không còn dùng được.');
    } catch (caught) {
      if (caught instanceof ApiError && caught.retryAfterSeconds) {
        setCooldown(caught.retryAfterSeconds);
        setRestartKey((key) => key + 1);
      }
      setError(caught instanceof ApiError ? caught.message : 'Không gửi được mã. Vui lòng thử lại.');
    } finally {
      setResending(false);
    }
  }

  return (
    <form
      className="space-y-6"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void verify();
      }}
    >
      <p className="text-base text-slate-600">
        Mã gồm 6 chữ số đã được gửi qua SMS tới <strong className="text-[#0f172a]">{phone}</strong>. Mã có hiệu lực 5 phút.
        {onChangePhone ? (
          <>
            {' '}
            <button type="button" onClick={onChangePhone} className="font-semibold text-[#b39264] underline-offset-4 hover:underline">
              Đổi số
            </button>
          </>
        ) : null}
      </p>
      <OtpInput value={code} onChange={setCode} onComplete={(value) => void verify(value)} disabled={pending} error={error} />
      {notice ? <Alert tone="info">{notice}</Alert> : null}
      <SubmitButton pending={pending} pendingLabel="Đang kiểm tra…">
        {submitLabel}
      </SubmitButton>
      <div className="text-center">
        <ResendCountdown seconds={cooldown} restartKey={restartKey} onResend={() => void resend()} pending={resending} />
      </div>
    </form>
  );
}
