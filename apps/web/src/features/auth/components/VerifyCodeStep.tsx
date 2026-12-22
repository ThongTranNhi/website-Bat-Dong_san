'use client';

import { useState } from 'react';
import { type AccessToken, ApiError, type OtpIssued } from '../api';
import { OtpInput } from './OtpInput';
import { ResendCountdown } from './ResendCountdown';
import { Alert, SubmitButton } from './fields';

/**
 * Bước nhập mã 6 chữ số dùng chung (đăng ký, đăng nhập bằng mã): hiện email nhận mã, cho đổi email,
 * đếm ngược gửi lại theo thời gian server trả về, tự gửi khi đủ 6 số.
 */
export function VerifyCodeStep({
  destination,
  resendAfterSeconds,
  resend,
  submit,
  onVerified,
  onChangeDestination,
  changeLabel = 'Đổi email',
  submitLabel = 'Xác minh',
}: {
  /** Email nhận mã, hiển thị cho người dùng kiểm tra. */
  destination: string;
  resendAfterSeconds: number;
  resend: () => Promise<OtpIssued>;
  submit: (code: string) => Promise<AccessToken | void>;
  onVerified: (result: AccessToken | void) => void | Promise<void>;
  onChangeDestination?: () => void;
  changeLabel?: string;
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
    setNotice(null);
    try {
      await onVerified(await submit(value));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Đã có lỗi xảy ra. Vui lòng thử lại.');
      setCode('');
    } finally {
      setPending(false);
    }
  }

  async function sendAgain() {
    setResending(true);
    setError(null);
    setNotice(null);
    try {
      const issued = await resend();
      setCooldown(issued.resendAfterSeconds);
      setRestartKey((key) => key + 1);
      setCode('');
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
      <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-base text-slate-700">
        Mã gồm 6 chữ số đã được gửi tới email
        <strong className="mt-1 block break-all text-lg text-[#0f172a]">{destination}</strong>
        <span className="mt-1 block text-sm text-slate-500">
          Mã có hiệu lực 5 phút. Không thấy email? Hãy xem thư mục Spam / Quảng cáo.
        </span>
        {onChangeDestination ? (
          <button
            type="button"
            onClick={onChangeDestination}
            className="mt-2 min-h-[44px] font-semibold text-[#b39264] underline-offset-4 hover:underline"
          >
            {changeLabel}
          </button>
        ) : null}
      </div>
      <OtpInput value={code} onChange={setCode} onComplete={(value) => void verify(value)} disabled={pending} error={error} />
      {notice ? <Alert tone="info">{notice}</Alert> : null}
      <SubmitButton pending={pending} pendingLabel="Đang kiểm tra…">
        {submitLabel}
      </SubmitButton>
      <div className="text-center">
        <ResendCountdown seconds={cooldown} restartKey={restartKey} onResend={() => void sendAgain()} pending={resending} />
      </div>
    </form>
  );
}
