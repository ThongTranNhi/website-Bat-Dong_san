import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { ROLE_LABEL } from '../lib/format';
import { isManager } from '../lib/roles';
import { isAdmin, useCurrentUser, useSession } from '../lib/session';
import type { CurrentUser } from '../lib/types';

export type Access = 'staff' | 'manager' | 'admin';

export interface NavItem {
  path: string;
  label: string;
  /** Ai thấy mục này. Chỉ để gọn giao diện; API vẫn kiểm tra permission từng thao tác. */
  access: Access;
}

export const NAV_ITEMS: NavItem[] = [
  { path: '/', label: 'Tổng quan', access: 'admin' },
  { path: '/kiem-duyet', label: 'Kiểm duyệt tin', access: 'admin' },
  { path: '/tin-dang', label: 'Quản lý tin đăng', access: 'admin' },
  { path: '/thanh-vien', label: 'Thành viên', access: 'admin' },
  { path: '/lead', label: 'Khách hàng (Lead)', access: 'staff' },
  { path: '/lich-hen', label: 'Lịch hẹn', access: 'staff' },
  { path: '/giao-dich', label: 'Giao dịch', access: 'staff' },
  { path: '/hieu-qua-crm', label: 'Hiệu quả CRM', access: 'manager' },
  { path: '/nhan-su', label: 'Nhân sự & phân quyền', access: 'admin' },
  { path: '/noi-dung', label: 'Nội dung website', access: 'admin' },
  { path: '/bao-cao-vi-pham', label: 'Báo cáo vi phạm', access: 'admin' },
  { path: '/thong-bao', label: 'Thông báo', access: 'admin' },
  { path: '/cai-dat', label: 'Cài đặt', access: 'admin' },
];

export function canAccess(user: CurrentUser, access: Access): boolean {
  if (access === 'admin') return isAdmin(user);
  if (access === 'manager') return isManager(user);
  return true;
}

function crumbs(pathname: string): { label: string; to?: string }[] {
  const item = NAV_ITEMS.filter((nav) => nav.path !== '/').find((nav) => pathname === nav.path || pathname.startsWith(`${nav.path}/`));
  if (!item) return [{ label: pathname === '/' ? 'Tổng quan' : 'Trang' }];
  const trail: { label: string; to?: string }[] = [{ label: 'Tổng quan', to: '/' }, { label: item.label, to: item.path }];
  if (pathname !== item.path) trail.push({ label: 'Chi tiết' });
  delete trail[trail.length - 1].to;
  return trail;
}

export function Layout() {
  const user = useCurrentUser();
  const { logout } = useSession();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const trail = crumbs(location.pathname);

  return (
    <div className="shell">
      <aside className={menuOpen ? 'sidebar sidebar-open' : 'sidebar'} id="admin-sidebar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">A</span>
          <span>
            Asteria Property
            <small>Quản trị · Business Demo</small>
          </span>
        </div>
        <nav aria-label="Quản trị">
          {NAV_ITEMS.filter((item) => canAccess(user, item.access)).map((item) => (
            <NavLink key={item.path} to={item.path} end={item.path === '/'} className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')} onClick={() => setMenuOpen(false)}>
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="main">
        <header className="topbar">
          <button type="button" className="btn btn-small menu-toggle" aria-controls="admin-sidebar" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
            ☰ Menu
          </button>
          <nav aria-label="Breadcrumb" className="breadcrumb">
            <ol>
              {trail.map((crumb) => (
                <li key={crumb.label}>{crumb.to ? <Link to={crumb.to}>{crumb.label}</Link> : <span aria-current="page">{crumb.label}</span>}</li>
              ))}
            </ol>
          </nav>
          <div className="row user-box">
            <span className="muted">
              {user.displayName} · {ROLE_LABEL[user.role] ?? user.role}
            </span>
            <a className="btn btn-small" href="/">
              Website
            </a>
            <button type="button" className="btn btn-small" onClick={() => void logout()}>
              Đăng xuất
            </button>
          </div>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
