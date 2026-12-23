'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { demoStepsDone } from '../auth/api';
import { useSession } from '../auth/session-context';

interface MenuItem {
  href: string;
  label: string;
  /** So khớp trang đang mở (mặc định: đúng đường dẫn). */
  isActive?: (pathname: string, status: string | null) => boolean;
}

const MENU: MenuItem[] = [
  { href: '/tai-khoan', label: 'Tổng quan' },
  { href: '/tai-khoan/ho-so', label: 'Hồ sơ cá nhân' },
  { href: '/tai-khoan/xac-minh', label: 'Xác minh tài khoản' },
  { href: '/tai-khoan/dang-tin', label: 'Đăng tin mới' },
  {
    href: '/tai-khoan/tin-dang',
    label: 'Tin đăng của tôi',
    isActive: (pathname, status) =>
      (pathname === '/tai-khoan/tin-dang' && status !== 'DRAFT') || pathname.startsWith('/tai-khoan/tin-dang/'),
  },
  {
    href: '/tai-khoan/tin-dang?status=DRAFT',
    label: 'Tin nháp',
    isActive: (pathname, status) => pathname === '/tai-khoan/tin-dang' && status === 'DRAFT',
  },
  { href: '/tai-khoan/thong-bao', label: 'Thông báo' },
  { href: '/tai-khoan/bao-mat', label: 'Bảo mật' },
];

/** Khung Member Dashboard: chỉ hiển thị khi đã đăng nhập; chưa đăng nhập thì chuyển tới /dang-nhap (nhớ trang đích). */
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
    <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[260px_1fr] lg:gap-8 lg:px-8 lg:py-12">
      <aside className="min-w-0">
        <div className="mb-4 flex items-center gap-3 lg:mb-6">
          <span
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#0d1927] font-serif text-xl text-[#c5a880]"
            aria-hidden="true"
          >
            {session.user.displayName.trim().charAt(0).toUpperCase() || 'A'}
          </span>
          <div className="min-w-0">
            <p className="truncate text-base font-semibold text-[#0f172a]">{session.user.displayName}</p>
            <p className="truncate text-sm text-slate-500">{session.user.email ?? session.user.phone}</p>
          </div>
        </div>
        <Suspense fallback={<AccountMenu pathname={pathname} status={null} />}>
          <AccountMenuWithParams pathname={pathname} />
        </Suspense>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function AccountMenuWithParams({ pathname }: { pathname: string }) {
  return <AccountMenu pathname={pathname} status={useSearchParams().get('status')} />;
}

function AccountMenu({ pathname, status }: { pathname: string; status: string | null }) {
  const session = useSession();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const done = session.user ? demoStepsDone(session.user) : 0;
  const isActive = (item: MenuItem) => (item.isActive ? item.isActive(pathname, status) : pathname === item.href);
  const current = MENU.find(isActive)?.label ?? 'Tài khoản';

  // Mobile: đóng menu sau khi chọn trang.
  useEffect(() => setOpen(false), [pathname, status]);

  return (
    <nav aria-label="Tài khoản">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="account-menu"
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-[48px] w-full items-center justify-between rounded-lg border border-slate-300 bg-white px-4 text-base font-semibold text-[#0f172a] lg:hidden"
      >
        <span>
          <span className="sr-only">Menu tài khoản: </span>
          {current}
        </span>
        <svg className={`h-5 w-5 transition ${open ? 'rotate-180' : ''}`} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <path d="M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4Z" />
        </svg>
      </button>
      <ul
        id="account-menu"
        className={`${open ? 'flex' : 'hidden'} mt-2 flex-col gap-1 rounded-lg border border-slate-200 bg-white p-2 lg:mt-0 lg:flex lg:border-0 lg:bg-transparent lg:p-0`}
      >
        {MENU.map((item) => {
          const active = isActive(item);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[44px] items-center justify-between gap-3 rounded-lg px-4 text-base transition ${
                  active ? 'bg-[#0d1927] font-semibold text-white' : 'text-[#0f172a] hover:bg-slate-100'
                }`}
              >
                {item.label}
                {item.href === '/tai-khoan/xac-minh' ? (
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                      done === 2 ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {done}/2
                  </span>
                ) : null}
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
            className="flex min-h-[44px] w-full items-center rounded-lg px-4 text-left text-base text-red-700 hover:bg-red-50"
          >
            Đăng xuất
          </button>
        </li>
      </ul>
    </nav>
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
