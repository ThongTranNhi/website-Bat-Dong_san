import { Link } from 'react-router-dom';
import { PageHeader } from '../components/ui';

export function NotFoundPage() {
  return (
    <>
      <PageHeader title="Không tìm thấy trang" />
      <div className="card">
        <Link to="/">Về trang đầu</Link>
      </div>
    </>
  );
}

/** Mục không thuộc quyền của tài khoản hiện tại (API cũng từ chối). */
export function NoAccessPage() {
  return (
    <>
      <PageHeader title="Không có quyền truy cập" />
      <div className="card">
        <p>Mục này dành cho vai trò khác. Liên hệ quản trị nếu bạn cần quyền truy cập.</p>
        <Link to="/lead">Về danh sách Lead</Link>
      </div>
    </>
  );
}
