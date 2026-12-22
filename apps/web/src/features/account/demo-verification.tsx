'use client';

import Link from 'next/link';
import { type CurrentUser, demoStepsDone } from '../auth/api';

/**
 * Xác minh tài khoản trong Business Demo: hai bước MINH HỌA (email, CCCD). Không gửi email, không thu thập giấy tờ
 * thật; trạng thái lưu trong database theo tài khoản và do backend quyết định.
 */
export const DEMO_STEPS = [
  {
    key: 'email' as const,
    label: 'Xác minh email',
    hint: 'Xác nhận email đăng ký (minh họa, không gửi email thật).',
    doneAt: (user: CurrentUser) => user.demoEmailVerifiedAt,
  },
  {
    key: 'identity' as const,
    label: 'Xác minh CCCD',
    hint: 'Mô phỏng quy trình xác minh căn cước (minh họa, không tải giấy tờ thật).',
    doneAt: (user: CurrentUser) => user.demoIdentityVerifiedAt,
  },
];

export function DemoBadge({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center rounded-full bg-[#faf6f0] px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-[#8a6d45] ring-1 ring-[#e6d3ba] ${className}`}>
      Demo · Minh họa
    </span>
  );
}

/** Thanh tiến độ x/2. */
export function DemoProgress({ user }: { user: CurrentUser }) {
  const done = demoStepsDone(user);
  return (
    <div>
      <div className="flex items-center justify-between text-sm font-semibold text-[#0f172a]">
        <span>Tiến độ xác minh</span>
        <span>{done}/2 bước</span>
      </div>
      <div
        className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200"
        role="progressbar"
        aria-label="Tiến độ xác minh tài khoản"
        aria-valuemin={0}
        aria-valuemax={2}
        aria-valuenow={done}
      >
        <div className={`h-full rounded-full transition-all ${done === 2 ? 'bg-green-600' : 'bg-[#c5a880]'}`} style={{ width: `${done * 50}%` }} />
      </div>
    </div>
  );
}

/** Danh sách hai bước kèm trạng thái (dùng ở Tổng quan và màn hình chặn đăng tin). */
export function DemoStepList({ user }: { user: CurrentUser }) {
  return (
    <ul className="divide-y divide-slate-200">
      {DEMO_STEPS.map((step) => {
        const done = Boolean(step.doneAt(user));
        return (
          <li key={step.key} className="flex items-center gap-4 py-4">
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                done ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-500'
              }`}
              aria-hidden="true"
            >
              {done ? '✓' : '•'}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-base font-semibold text-[#0f172a]">{step.label}</p>
              <p className="text-sm text-slate-500">{done ? 'Đã hoàn thành xác minh Demo' : 'Chưa hoàn thành'}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Màn hình thay cho trình đăng tin khi tài khoản chưa xong hai bước xác minh minh họa. */
export function VerificationGate({ user }: { user: CurrentUser }) {
  return (
    <section className="mx-auto max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <DemoBadge />
      <h1 className="mt-3 font-serif text-2xl text-[#0f172a] sm:text-3xl">Hoàn thiện xác minh tài khoản</h1>
      <p className="mt-2 text-base text-slate-600">
        Để đảm bảo nguồn tin ký gửi đáng tin cậy, bạn cần hoàn thành hai bước xác minh dưới đây trước khi đăng tin.
      </p>
      <div className="mt-6">
        <DemoProgress user={user} />
      </div>
      <div className="mt-2">
        <DemoStepList user={user} />
      </div>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Link
          href="/tai-khoan/xac-minh?next=%2Ftai-khoan%2Fdang-tin"
          className="flex min-h-[48px] items-center justify-center rounded-lg bg-[#0d1927] px-6 text-base font-semibold text-white hover:bg-[#142232]"
        >
          Xác minh ngay
        </Link>
        <Link
          href="/tai-khoan"
          className="flex min-h-[48px] items-center justify-center rounded-lg border border-slate-300 px-6 text-base font-semibold text-[#0f172a] hover:bg-slate-50"
        >
          Quay lại
        </Link>
      </div>
    </section>
  );
}
