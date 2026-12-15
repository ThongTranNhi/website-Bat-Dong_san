'use client';

import { useEffect, useState } from 'react';

/** Nút "Gửi lại mã" với đếm ngược; `seconds` lấy từ phản hồi của API (resendAfterSeconds). */
export function ResendCountdown({
  seconds,
  restartKey,
  onResend,
  pending,
}: {
  seconds: number;
  /** Đổi giá trị để bắt đầu đếm lại (sau mỗi lần gửi thành công). */
  restartKey: number;
  onResend: () => void;
  pending?: boolean;
}) {
  const [remaining, setRemaining] = useState(seconds);

  useEffect(() => {
    setRemaining(seconds);
    const timer = window.setInterval(() => setRemaining((value) => (value > 0 ? value - 1 : 0)), 1000);
    return () => window.clearInterval(timer);
  }, [seconds, restartKey]);

  if (remaining > 0) {
    return (
      <p className="text-base text-slate-600" aria-live="polite">
        Gửi lại mã sau <span className="font-semibold tabular-nums text-[#0f172a]">{remaining}s</span>
      </p>
    );
  }
  return (
    <button
      type="button"
      onClick={onResend}
      disabled={pending}
      className="min-h-[44px] text-base font-semibold text-[#b39264] underline-offset-4 hover:text-[#0d1927] hover:underline disabled:opacity-60"
    >
      {pending ? 'Đang gửi…' : 'Gửi lại mã'}
    </button>
  );
}
