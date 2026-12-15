'use client';

import Link from 'next/link';
import { useSession } from '../session-context';

/** Lối vào tài khoản trên header: "Đăng nhập" khi chưa đăng nhập, tên + avatar khi đã đăng nhập. */
export function HeaderAccount() {
  const { status, user } = useSession();
  if (status === 'authenticated' && user) {
    return (
      <Link href="/tai-khoan" className="flex min-h-[44px] items-center gap-2 text-sm font-semibold text-slate-700 hover:text-red-800">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0d1927] text-[#c5a880]" aria-hidden="true">
          {user.displayName.trim().charAt(0).toUpperCase() || 'A'}
        </span>
        <span className="hidden max-w-[10rem] truncate sm:inline">{user.displayName}</span>
        <span className="sr-only sm:hidden">Tài khoản</span>
      </Link>
    );
  }
  return (
    <Link href="/dang-nhap" className="flex min-h-[44px] items-center whitespace-nowrap text-sm font-semibold text-slate-700 hover:text-red-800">
      Đăng nhập
    </Link>
  );
}
