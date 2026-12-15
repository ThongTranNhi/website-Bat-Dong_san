'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useSession } from '../auth/session-context';

interface MenuItem {
  href: string;
  label: string;
  /** Chức năng thuộc giai đoạn sau: hiển thị nhưng không bấm được. */
  upcoming?: boolean;
}

const MENU: MenuItem[] = [
  { href: '/tai-khoan', label: 'Tổng quan' },
  { href: '/tai-khoan/tin-dang', label: 'Tin đăng của tôi' },
  { href: '/tai-khoan/dang-tin', label: 'Đăng tin mới' },
  { href: '/tai-khoan/ho-so', label: 'Hồ sơ cá nhân' },
  { href: '/tai-khoan/xac-minh', label: 'Xác minh danh tính', upcoming: true },
  { href: '/tai-khoan/bao-mat', label: 'Bảo mật & phiên đăng nhập' },
];

/** Khung Member Dashboard: chỉ hiển thị khi đã đăng nhập; chưa đăng nhập thì chuyển tới /dang-nhap. */
export function AccountShell({ children }: { children: React.ReactNode }) {
  const session = useSession();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (session.status === 'anonymous') router.replace(`/dang-nhap?next=${encodeURIComponent(pathname)}`);
  }, [session.status, router, pathname]);

  if (session.status !== 'authenticated' || !session.user) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-base text-slate-500" role="status">
        Đang tải tài khoản…
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[260px_1fr] lg:px-8 lg:py-12">
      <aside className="min-w-0">
        <div className="mb-6 flex items-center gap-3">
          <span
            className="flex h-12 w-12 items-center justify-center rounded-full bg-[#0d1927] font-serif text-xl text-[#c5a880]"
            aria-hidden="true"
          >
            {session.user.displayName.trim().charAt(0).toUpperCase() || 'A'}
          </span>
          <div className="min-w-0">
            <p className="truncate text-base font-semibold text-[#0f172a]">{session.user.displayName}</p>
            <p className="text-sm text-slate-500">{session.user.phone ?? session.user.email}</p>
          </div>
        </div>
        <nav aria-label="Tài khoản">
          <ul className="flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible">
            {MENU.map((item) => {
              const active =
                pathname === item.href || (item.href === '/tai-khoan/tin-dang' && pathname.startsWith('/tai-khoan/tin-dang/'));
              if (item.upcoming) {
                return (
                  <li key={item.href}>
                    <span
                      className="flex min-h-[44px] items-center justify-between gap-3 whitespace-nowrap rounded-lg px-4 text-base text-slate-400"
                      aria-disabled="true"
                    >
                      {item.label}
                      <small className="rounded bg-slate-100 px-2 py-0.5 text-xs">Sắp có</small>
                    </span>
                  </li>
                );
              }
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-[44px] items-center whitespace-nowrap rounded-lg px-4 text-base transition ${
                      active ? 'bg-[#0d1927] font-semibold text-white' : 'text-[#0f172a] hover:bg-slate-100'
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
            <li>
              <button
                type="button"
                onClick={async () => {
                  await session.signOut();
                  router.replace('/dang-nhap');
                }}
                className="flex min-h-[44px] w-full items-center whitespace-nowrap rounded-lg px-4 text-left text-base text-red-700 hover:bg-red-50"
              >
                Đăng xuất
              </button>
            </li>
          </ul>
        </nav>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function Panel({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <h2 className="font-serif text-2xl text-[#0f172a]">{title}</h2>
      {description ? <p className="mt-2 text-base text-slate-600">{description}</p> : null}
      <div className="mt-6">{children}</div>
    </section>
  );
}
