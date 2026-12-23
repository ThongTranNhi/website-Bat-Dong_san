import { PageHeader } from '../components/ui';

/** Chức năng chưa có API / bảng dữ liệu: ghi rõ trạng thái thay vì hiện số liệu giả. */
export function PlannedPage({ title, needs }: { title: string; needs: string }) {
  return (
    <>
      <PageHeader title={title} />
      <div className="card">
        <p>
          <strong>Chưa triển khai.</strong> {needs}
        </p>
        <p className="muted">Trang này không hiển thị dữ liệu mẫu để tránh nhầm với số liệu thật.</p>
      </div>
    </>
  );
}

export function NotFoundPage() {
  return (
    <>
      <PageHeader title="Không tìm thấy trang" />
      <div className="card">
        <a href="/admin/">Về trang Tổng quan</a>
      </div>
    </>
  );
}
