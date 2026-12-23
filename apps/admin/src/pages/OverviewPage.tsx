import { Link } from 'react-router-dom';
import { DailyBarChart, StatusBars } from '../components/BarChart';
import { ErrorBox, Loading, PageHeader } from '../components/ui';
import { formatDateTime, formatNumber, LEAD_STATUS_LABEL, LISTING_STATUS_LABEL, sum, USER_STATUS_LABEL } from '../lib/format';
import type { ListingStatus, Overview, UserStatus } from '../lib/types';
import { useApi } from '../lib/useApi';

export function OverviewPage() {
  const { data, error, loading, reload } = useApi<Overview>('/admin/overview?days=14');

  return (
    <>
      <PageHeader
        title="Tổng quan"
        description={data ? `Số liệu thực từ hệ thống, cập nhật ${formatDateTime(data.generatedAt)}` : 'Số liệu thực từ hệ thống'}
        actions={
          <button type="button" className="btn btn-small" onClick={reload} disabled={loading}>
            Tải lại
          </button>
        }
      />
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : null}
      {data ? (
        <>
          <section className="tiles" aria-label="Chỉ số chính">
            <Link to="/kiem-duyet" className="tile tile-link">
              <span className="tile-label">Chờ kiểm duyệt</span>
              <span className="tile-value">{formatNumber(data.pendingModeration)}</span>
              <span className="tile-note">Mở hàng chờ →</span>
            </Link>
            <div className="tile">
              <span className="tile-label">Tin đang hiển thị</span>
              <span className="tile-value">{formatNumber(data.listingsByStatus.PUBLISHED ?? 0)}</span>
              <span className="tile-note">Tổng {formatNumber(sum(data.listingsByStatus))} tin</span>
            </div>
            <div className="tile">
              <span className="tile-label">Thành viên hoạt động</span>
              <span className="tile-value">{formatNumber(data.membersByStatus.ACTIVE ?? 0)}</span>
              <span className="tile-note">Tổng {formatNumber(sum(data.membersByStatus))} tài khoản</span>
            </div>
            <div className="tile">
              <span className="tile-label">Lead mới</span>
              <span className="tile-value">{formatNumber(data.leadsByStatus.NEW ?? 0)}</span>
              <span className="tile-note">Tổng {formatNumber(sum(data.leadsByStatus))} lead</span>
            </div>
          </section>

          <section className="grid-2">
            <div className="card">
              <DailyBarChart title="Tin đăng mới theo ngày (14 ngày)" points={data.daily.map((day) => ({ date: day.date, value: day.listings }))} />
            </div>
            <div className="card">
              <DailyBarChart title="Thành viên mới theo ngày (14 ngày)" points={data.daily.map((day) => ({ date: day.date, value: day.members }))} />
            </div>
            <div className="card">
              <DailyBarChart title="Lead mới theo ngày (14 ngày)" points={data.daily.map((day) => ({ date: day.date, value: day.leads }))} />
            </div>
            <div className="card">
              <h2 className="card-title">Tin đăng theo trạng thái</h2>
              <StatusBars
                rows={(Object.keys(LISTING_STATUS_LABEL) as ListingStatus[]).map((status) => ({
                  label: LISTING_STATUS_LABEL[status],
                  value: data.listingsByStatus[status] ?? 0,
                }))}
              />
              <h2 className="card-title">Thành viên theo trạng thái</h2>
              <StatusBars
                rows={(Object.keys(USER_STATUS_LABEL) as UserStatus[]).map((status) => ({
                  label: USER_STATUS_LABEL[status],
                  value: data.membersByStatus[status] ?? 0,
                }))}
              />
              <h2 className="card-title">Lead theo trạng thái</h2>
              {sum(data.leadsByStatus) === 0 ? (
                <p className="muted">Chưa có lead nào.</p>
              ) : (
                <StatusBars rows={Object.entries(LEAD_STATUS_LABEL).map(([status, label]) => ({ label, value: data.leadsByStatus[status] ?? 0 }))} />
              )}
            </div>
          </section>
        </>
      ) : null}
    </>
  );
}
