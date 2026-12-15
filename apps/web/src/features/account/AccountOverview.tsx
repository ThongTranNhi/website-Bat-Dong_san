'use client';

import Link from 'next/link';
import { useSession } from '../auth/session-context';
import { Panel } from './AccountShell';

function formatDate(value: string | null): string {
  return value ? new Date(value).toLocaleDateString('vi-VN') : '—';
}

/** Tổng quan tài khoản: chỉ dữ liệu thật từ API; chức năng chưa làm được ghi rõ "sắp có". */
export function AccountOverview() {
  const { user } = useSession();
  if (!user) return null;

  const checklist = [
    { done: Boolean(user.phoneVerifiedAt), label: 'Xác minh số điện thoại', detail: user.phoneVerifiedAt ? `Đã xác minh ${formatDate(user.phoneVerifiedAt)}` : 'Chưa xác minh' },
    { done: Boolean(user.email), label: 'Thêm email liên hệ', detail: user.email ?? 'Chưa có email', href: '/tai-khoan/ho-so' },
    { done: false, label: 'Xác minh danh tính (CCCD)', detail: 'Sắp có — giúp tin ký gửi được ưu tiên xác thực' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-bold uppercase tracking-[0.14em] text-[#b39264]">Tài khoản thành viên</p>
        <h1 className="mt-2 font-serif text-3xl text-[#0f172a] sm:text-4xl">Xin chào, {user.displayName}</h1>
      </div>

      {user.deletionRequestedAt ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-base text-amber-900" role="status">
          Bạn đã gửi yêu cầu xóa tài khoản ngày {formatDate(user.deletionRequestedAt)}. Bộ phận hỗ trợ sẽ liên hệ để xác nhận.
        </div>
      ) : null}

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
              {!item.done && item.href ? (
                <Link href={item.href} className="min-h-[44px] content-center text-base font-semibold text-[#b39264] hover:underline">
                  Cập nhật
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      </Panel>

      <Panel
        title="Tin đăng ký gửi"
        description="Đăng tin theo 5 bước: loại tin, vị trí trên bản đồ, thông tin & giá, hình ảnh, thông tin chủ nhà. Tin hiển thị 30 ngày sau khi được duyệt."
      >
        <div className="flex flex-wrap gap-3">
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
