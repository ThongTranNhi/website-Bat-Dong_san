'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { demoStepsDone } from '../api';
import { useSession } from '../session-context';

const POST_PATH = '/tai-khoan/dang-tin';
const POST_BUTTON =
  'flex min-h-[44px] items-center whitespace-nowrap rounded-lg bg-red-800 px-3 text-sm font-semibold text-white shadow-sm transition hover:bg-red-900 sm:px-4';
const TEXT_LINK = 'flex min-h-[44px] items-center whitespace-nowrap text-sm font-semibold text-slate-700 hover:text-red-800';

/**
 * Khu vực tài khoản trên header.
 * - Chưa đăng nhập: Đăng nhập · Đăng ký · Đăng tin (Đăng tin → đăng nhập, nhớ trang đăng tin để quay lại).
 * - Đã đăng nhập: Đăng tin · avatar + tên mở menu tài khoản.
 */
export function HeaderAccount() {
  const { status, user } = useSession();

  if (status === 'authenticated' && user) {
    return (
      <>
        <Link href={POST_PATH} className={POST_BUTTON}>
          Đăng tin
        </Link>
        <AccountMenu />
      </>
    );
  }
  return (
    <>
      <Link href="/dang-nhap" className={TEXT_LINK}>
        Đăng nhập
      </Link>
      <Link href="/dang-ky" className={TEXT_LINK}>
        Đăng ký
      </Link>
      <Link href={`/dang-nhap?next=${encodeURIComponent(POST_PATH)}`} className={POST_BUTTON}>
        Đăng tin
      </Link>
    </>
  );
}

function AccountMenu() {
  const { user, signOut } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  // Đóng khi chuyển trang.
  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!user) return null;
  const done = demoStepsDone(user);
  const initial = user.displayName.trim().charAt(0).toUpperCase() || 'A';
  const items: Array<{ href: string; label: string; badge?: string }> = [
    { href: '/tai-khoan', label: 'Trang cá nhân' },
    { href: POST_PATH, label: 'Đăng tin mới' },
    { href: '/tai-khoan/tin-dang', label: 'Tin đăng của tôi' },
    { href: '/tai-khoan/xac-minh', label: 'Xác minh tài khoản', badge: `${done}/2` },
    { href: '/tai-khoan/bao-mat', label: 'Cài đặt bảo mật' },
  ];

  return (
    <div ref={container} className="relative">
      <button
        ref={button}
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-[44px] items-center gap-2 rounded-lg px-1 text-sm font-semibold text-slate-700 hover:text-red-800 focus:outline-none focus:ring-2 focus:ring-[#c5a880]"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0d1927] text-[#c5a880]" aria-hidden="true">
          {initial}
        </span>
        <span className="hidden max-w-[10rem] truncate sm:inline">{user.displayName}</span>
        <span className="sr-only">Menu tài khoản</span>
        <svg className="hidden h-4 w-4 sm:block" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <path d="M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4Z" />
        </svg>
      </button>
      {open ? (
        <div
          id={menuId}
          className="absolute right-0 top-full z-50 mt-2 w-64 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white py-2 shadow-lg"
        >
          <div className="border-b border-slate-100 px-4 pb-3 pt-1">
            <p className="truncate text-base font-semibold text-[#0f172a]">{user.displayName}</p>
            <p className="truncate text-sm text-slate-500">{user.email ?? user.phone}</p>
          </div>
          <ul className="py-1">
            {items.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="flex min-h-[44px] items-center justify-between gap-3 px-4 text-base text-[#0f172a] hover:bg-slate-50"
                >
                  {item.label}
                  {item.badge ? (
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        done === 2 ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {item.badge}
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
          <div className="border-t border-slate-100 pt-1">
            <button
              type="button"
              onClick={async () => {
                setOpen(false);
                await signOut();
                router.replace('/');
              }}
              className="flex min-h-[44px] w-full items-center px-4 text-left text-base text-red-700 hover:bg-red-50"
            >
              Đăng xuất
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
