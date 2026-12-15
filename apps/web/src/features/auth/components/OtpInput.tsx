'use client';

import { useEffect, useRef } from 'react';

const LENGTH = 6;

/**
 * Ô nhập mã OTP 6 chữ số: tự chuyển ô khi gõ, Backspace về ô trước, dán cả mã một lần,
 * hỗ trợ tự điền mã từ SMS (autocomplete="one-time-code").
 */
export function OtpInput({
  value,
  onChange,
  onComplete,
  disabled,
  error,
  label = 'Mã xác minh',
}: {
  value: string;
  onChange: (value: string) => void;
  onComplete?: (code: string) => void;
  disabled?: boolean;
  error?: string | null;
  label?: string;
}) {
  const inputs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: LENGTH }, (_, index) => value[index] ?? '');

  useEffect(() => {
    inputs.current[0]?.focus();
  }, []);

  function update(next: string, focusIndex: number) {
    const clean = next.replace(/\D/g, '').slice(0, LENGTH);
    onChange(clean);
    inputs.current[Math.min(focusIndex, LENGTH - 1)]?.focus();
    if (clean.length === LENGTH) onComplete?.(clean);
  }

  function handleInput(index: number, raw: string) {
    const typed = raw.replace(/\D/g, '');
    if (!typed) return;
    if (typed.length > 1) {
      // Dán hoặc tự điền: đặt từ ô hiện tại trở đi.
      update(value.slice(0, index) + typed, index + typed.length);
      return;
    }
    update(value.slice(0, index) + typed + value.slice(index + 1), index + 1);
  }

  function handleKeyDown(index: number, event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Backspace') {
      event.preventDefault();
      // Mã luôn liền mạch (không có ô trống ở giữa).
      if (index < value.length) {
        onChange(value.slice(0, index) + value.slice(index + 1));
      } else if (index > 0) {
        onChange(value.slice(0, index - 1));
        inputs.current[index - 1]?.focus();
      }
    } else if (event.key === 'ArrowLeft' && index > 0) {
      inputs.current[index - 1]?.focus();
    } else if (event.key === 'ArrowRight' && index < LENGTH - 1) {
      inputs.current[index + 1]?.focus();
    }
  }

  return (
    <fieldset>
      <legend className="mb-2 block text-sm font-semibold text-[#0f172a]">{label}</legend>
      <div
        className="flex justify-between gap-2"
        onPaste={(event) => {
          event.preventDefault();
          update(event.clipboardData.getData('text'), LENGTH - 1);
        }}
      >
        {digits.map((digit, index) => (
          <input
            key={index}
            ref={(element) => {
              inputs.current[index] = element;
            }}
            value={digit}
            onChange={(event) => handleInput(index, event.target.value)}
            onKeyDown={(event) => handleKeyDown(index, event)}
            onFocus={(event) => {
              // Không cho nhập cách quãng: chuyển về ô trống đầu tiên.
              if (index > value.length) inputs.current[value.length]?.focus();
              else event.target.select();
            }}
            inputMode="numeric"
            autoComplete={index === 0 ? 'one-time-code' : 'off'}
            pattern="[0-9]*"
            maxLength={LENGTH}
            disabled={disabled}
            aria-label={`Chữ số ${index + 1} trên ${LENGTH}`}
            aria-invalid={error ? true : undefined}
            className={`h-14 w-12 rounded-lg border text-center text-2xl font-semibold text-[#0f172a] focus:outline-none focus:ring-2 focus:ring-[#c5a880] sm:w-14 ${
              error ? 'border-red-600' : 'border-slate-300'
            }`}
          />
        ))}
      </div>
      {error ? (
        <p className="mt-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
