'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { demoStepsDone, SMS_ENABLED } from '../auth/api';
import { useAuthOptions } from '../auth/auth-options';
import { useSession } from '../auth/session-context';
import { useListingsApi } from '../listings/listings-api';
import type { MemberListingStatus } from '../listings/types';
import { Panel } from './AccountShell';
import { DemoBadge, DemoProgress, DemoStepList } from './demo-verification';

function formatDate(value: string | null): string {
  return value ? new Date(value).toLocaleDateString('vi-VN') : '—';
}

/** Số tin theo trạng thái hiển thị trên Tổng quan (undefined = tất cả). */
const STAT_TILES: Array<{ status: MemberListingStatus | undefined; label: string; href: string }> = [
  { status: undefined, label: 'Tổng số tin', href: '/tai-khoan/tin-dang' },
  { status: 'DRAFT', label: 'Bản nháp', href: '/tai-khoan/tin-dang?status=DRAFT' },
  { status: 'PENDING_REVIEW', label: 'Chờ duyệt', href: '/tai-khoan/tin-dang?status=PENDING_REVIEW' },
  { status: 'CHANGES_REQUESTED', label: 'Cần sửa', href: '/tai-khoan/tin-dang?status=CHANGES_REQUESTED' },
  { status: 'PUBLISHED', label: 'Đang hiển thị', href: '/tai-khoan/tin-dang?status=PUBLISHED' },
];

/** Đếm tin bằng API danh sách có sẵn (totalItems, pageSize=1) — số liệu thật từ backend. */
function useListingCounts(): { counts: Array<number | null>; failed: boolean } {
  const api = useListingsApi();
  const [counts, setCounts] = useState<Array<number | null>>(STAT_TILES.map(() => null));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.all(STAT_TILES.map((tile) => api.count(tile.status)))
      .then((values) => {
        if (active) setCounts(values);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [api]);
  return { counts, failed };
}

/** Tổng quan tài khoản: chỉ dữ liệu thật từ API. */
export function AccountOverview() {
  const { user } = useSession();
  const options = useAuthOptions();
  const { counts, failed } = useListingCounts();
  if (!user) return null;

  const demo = options?.demoMode === true;
  const verified = demoStepsDone(user) === 2;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-bold uppercase tracking-[0.14em] text-[#b39264]">Tài khoản thành viên</p>
        <h1 className="mt-2 break-words font-serif text-3xl text-[#0f172a] sm:text-4xl">Xin chào, {user.displayName}</h1>
      </div>

      {user.deletionRequestedAt ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-base text-amber-900" role="status">
          Bạn đã gửi yêu cầu xóa tài khoản ngày {formatDate(user.deletionRequestedAt)}. Bộ phận hỗ trợ sẽ liên hệ để xác nhận.
        </div>
      ) : null}

      {demo ? (
        <section
          className={`rounded-xl border p-6 shadow-sm sm:p-8 ${verified ? 'border-green-200 bg-green-50' : 'border-[#e6d3ba] bg-[#faf6f0]'}`}
        >
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-serif text-2xl text-[#0f172a]">{verified ? 'Tài khoản đã sẵn sàng đăng tin' : 'Hoàn thiện xác minh để đăng tin'}</h2>
            <DemoBadge />
          </div>
          <p className="mt-2 text-base text-slate-700">
            {verified
              ? 'Bạn đã hoàn thành hai bước xác minh. Hãy đăng tin ký gửi đầu tiên của bạn.'
              : 'Hoàn thành xác minh email và CCCD (minh họa) để mở khóa chức năng đăng tin.'}
          </p>
          <div className="mt-5 max-w-md">
            <DemoProgress user={user} />
          </div>
          <Link
            href={verified ? '/tai-khoan/dang-tin' : '/tai-khoan/xac-minh'}
            className="mt-6 inline-flex min-h-[48px] items-center justify-center rounded-lg bg-[#0d1927] px-6 text-base font-semibold text-white hover:bg-[#142232]"
          >
            {verified ? 'Đăng tin ngay' : 'Xác minh ngay'}
          </Link>
          {!verified ? (
            <div className="mt-4 max-w-md">
              <DemoStepList user={user} />
            </div>
          ) : null}
        </section>
      ) : options ? (
        <RealVerificationChecklist />
      ) : null}

      <Panel title="Tin đăng ký gửi" description="Số tin theo trạng thái. Tin hiển thị 30 ngày sau khi được duyệt.">
        {failed ? (
          <p className="text-base text-slate-500" role="status">
            Chưa tải được số liệu tin đăng. Vui lòng tải lại trang.
          </p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
            {STAT_TILES.map((tile, index) => (
              <li key={tile.label}>
                <Link href={tile.href} className="block rounded-lg border border-slate-200 p-4 transition hover:border-[#c5a880] hover:bg-slate-50">
                  <span className="block font-serif text-3xl text-[#0f172a]">{counts[index] ?? '…'}</span>
                  <span className="mt-1 block text-sm text-slate-600">{tile.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/tai-khoan/dang-tin"
            className="flex min-h-[48px] items-center rounded-lg bg-[#0d1927] px-6 text-base font-semibold text-white hover:bg-[#142232]"
          >
            Đăng tin mới
          </Link>
          <Link
            href="/tai-khoan/tin-dang"
            className="flex min-h-[48px] items-center rounded-lg border border-slate-300 px-6 text-base font-semibold text-[#0f172a] hover:bg-slate-50"
          >
            Quản lý tin đăng
          </Link>
        </div>
      </Panel>
    </div>
  );
}

/** Ngoài Business Demo: các bước xác minh thật (email; số điện thoại khi có SMS). */
function RealVerificationChecklist() {
  const { user } = useSession();
  if (!user) return null;
  const checklist = [
    ...(SMS_ENABLED
      ? [{ done: Boolean(user.phoneVerifiedAt), label: 'Xác minh số điện thoại', detail: user.phoneVerifiedAt ? `Đã xác minh ${formatDate(user.phoneVerifiedAt)}` : 'Chưa xác minh' }]
      : []),
    {
      done: Boolean(user.email && user.emailVerifiedAt),
      label: 'Xác minh email',
      detail: !user.email ? 'Chưa có email' : user.emailVerifiedAt ? `${user.email} · đã xác minh` : `${user.email} · chưa xác minh`,
    },
  ];
  return (
    <Panel title="Hoàn thiện hồ sơ" description="Các bước giúp tin ký gửi của bạn được duyệt nhanh hơn.">
      <ul className="divide-y divide-slate-200">
        {checklist.map((item) => (
          <li key={item.label} className="flex items-center gap-4 py-4">
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                item.done ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-500'
              }`}
              aria-hidden="true"
            >
              {item.done ? '✓' : '•'}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-base font-semibold text-[#0f172a]">
                {item.label}
                <span className="sr-only">{item.done ? ' — đã xong' : ' — chưa xong'}</span>
              </p>
              <p className="truncate text-sm text-slate-500">{item.detail}</p>
            </div>
            {!item.done ? (
              <Link href="/tai-khoan/ho-so" className="min-h-[44px] content-center text-base font-semibold text-[#b39264] hover:underline">
                Cập nhật
              </Link>
            ) : null}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
