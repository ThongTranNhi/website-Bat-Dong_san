'use client';

import { useId, useState } from 'react';

const INPUT =
  'block w-full min-h-[48px] rounded-lg border bg-white px-4 text-base text-[#0f172a] placeholder:text-slate-400 ' +
  'focus:outline-none focus:ring-2 focus:ring-[#c5a880] focus:border-[#b39264] disabled:bg-slate-100';

interface FieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string;
  error?: string | null;
  hint?: string;
}

export function TextField({ label, error, hint, className, ...input }: FieldProps) {
  const id = useId();
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block text-sm font-semibold text-[#0f172a]">
        {label}
      </label>
      <input
        id={id}
        className={`${INPUT} ${error ? 'border-red-600' : 'border-slate-300'}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...input}
      />
      {hint && !error ? (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-slate-500">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function PhoneField(props: Omit<FieldProps, 'type' | 'inputMode' | 'autoComplete'>) {
  return <TextField type="tel" inputMode="tel" autoComplete="tel" placeholder="0912 345 678" maxLength={20} {...props} />;
}

export function PasswordField({ label, error, hint, className, ...input }: FieldProps) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block text-sm font-semibold text-[#0f172a]">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          className={`${INPUT} pr-20 ${error ? 'border-red-600' : 'border-slate-300'}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          maxLength={128}
          {...input}
        />
        <button
          type="button"
          onClick={() => setVisible((value) => !value)}
          className="absolute inset-y-0 right-0 min-w-[64px] px-3 text-sm font-semibold text-[#b39264] hover:text-[#0d1927]"
          aria-controls={id}
          aria-pressed={visible}
        >
          {visible ? 'Ẩn' : 'Hiện'}
        </button>
      </div>
      {hint && !error ? (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-slate-500">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function Checkbox({
  label,
  error,
  ...input
}: { label: React.ReactNode; error?: string | null } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const id = useId();
  return (
    <div>
      <div className="flex min-h-[44px] items-start gap-3">
        <input
          id={id}
          type="checkbox"
          className="mt-1 h-5 w-5 shrink-0 rounded border-slate-400 accent-[#0d1927]"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          {...input}
        />
        <label htmlFor={id} className="text-base text-slate-700">
          {label}
        </label>
      </div>
      {error ? (
        <p id={`${id}-error`} className="text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function SubmitButton({
  pending,
  children,
  pendingLabel = 'Đang xử lý…',
  ...button
}: { pending?: boolean; pendingLabel?: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="submit"
      disabled={pending || button.disabled}
      aria-busy={pending || undefined}
      className="flex min-h-[48px] w-full items-center justify-center rounded-lg bg-[#0d1927] px-6 text-base font-semibold text-white transition hover:bg-[#142232] focus:outline-none focus:ring-2 focus:ring-[#c5a880] focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
      {...button}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}

export function Alert({ tone = 'error', children }: { tone?: 'error' | 'info' | 'success'; children: React.ReactNode }) {
  const styles = {
    error: 'border-red-200 bg-red-50 text-red-800',
    info: 'border-[#e6d3ba] bg-[#faf6f0] text-[#5b4a33]',
    success: 'border-green-200 bg-green-50 text-green-800',
  }[tone];
  return (
    <div className={`rounded-lg border px-4 py-3 text-base ${styles}`} role={tone === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}

export function PasswordStrength({ score }: { score: number }) {
  const labels = ['Quá ngắn', 'Tạm được', 'Khá', 'Mạnh', 'Rất mạnh'];
  return (
    <div className="mt-2" aria-live="polite">
      <div className="flex gap-1" aria-hidden="true">
        {[1, 2, 3, 4].map((step) => (
          <span key={step} className={`h-1.5 flex-1 rounded ${score >= step ? 'bg-[#b39264]' : 'bg-slate-200'}`} />
        ))}
      </div>
      <p className="mt-1 text-sm text-slate-500">Độ mạnh: {labels[score]}</p>
    </div>
  );
}
