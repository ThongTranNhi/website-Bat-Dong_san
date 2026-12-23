import { Link } from 'react-router-dom';
import { StatusBars } from '../components/BarChart';
import { Tabs } from '../components/Modal';
import { Empty, ErrorBox, Loading, PageHeader } from '../components/ui';
import { formatDateTime, formatNumber, formatPrice, LEAD_SOURCE_LABEL, LEAD_STATUS_LABEL, LEAD_STATUS_ORDER } from '../lib/format';
import type { CrmStats } from '../lib/types';
import { useApi } from '../lib/useApi';
import { useFilters } from '../lib/useFilters';

type Days = '7' | '30' | '90';

export function CrmStatsPage() {
  const { values, update } = useFilters(['days'] as const);
  const days: Days = values.days === '7' || values.days === '90' ? values.days : '30';
  const { data, error, loading, reload } = useApi<CrmStats>(`/crm/stats?days=${days}`);

  return (
    <>
      <PageHeader
        title="Hiệu quả xử lý Lead"
        description={data ? `Lead tạo từ ${formatDateTime(data.since)} · số liệu thật từ CRM` : 'Số liệu thật từ CRM'}
        actions={
          <Tabs<Days>
            label="Khoảng thời gian"
            value={days}
            options={[
              { value: '7', label: '7 ngày' },
              { value: '30', label: '30 ngày' },
              { value: '90', label: '90 ngày' },
            ]}
            onChange={(next) => update({ days: next === '30' ? '' : next })}
          />
        }
      />
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : null}
      {data ? (
        <>
          <section className="tiles" aria-label="Chỉ số chính">
            <Link to="/lead?assigneeId=none" className="tile tile-link">
              <span className="tile-label">Chưa phân công</span>
              <span className="tile-value">{formatNumber(data.totals.unassigned)}</span>
              <span className="tile-note">Trên tổng {formatNumber(data.totals.leads)} Lead →</span>
            </Link>
            <div className="tile">
              <span className="tile-label">Quá hạn liên hệ</span>
              <span className="tile-value">{formatNumber(data.totals.overdue)}</span>
              <span className="tile-note">Đã giao nhưng chưa gọi (theo SLA trong Cài đặt)</span>
            </div>
            <div className="tile">
              <span className="tile-label">Tỷ lệ chốt</span>
              <span className="tile-value">{data.conversionRate === null ? '—' : `${Math.round(data.conversionRate * 100)}%`}</span>
              <span className="tile-note">
                {formatNumber(data.totals.won)} thành công / {formatNumber(data.totals.won + data.totals.lost)} Lead đã đóng
              </span>
            </div>
            <Link to="/giao-dich?status=COMPLETED" className="tile tile-link">
              <span className="tile-label">Giá trị giao dịch hoàn tất</span>
              <span className="tile-value">{formatPrice(data.deals.completedValue)}</span>
              <span className="tile-note">
                {formatNumber(data.deals.completed)} giao dịch · hoa hồng {formatPrice(data.deals.commission)}
              </span>
            </Link>
          </section>
          <div className="grid-2">
            <section className="card">
              <h2 className="card-title">Lead theo trạng thái</h2>
              <StatusBars rows={LEAD_STATUS_ORDER.map((code) => ({ label: LEAD_STATUS_LABEL[code], value: data.byStatus[code] ?? 0 }))} />
            </section>
            <section className="card">
              <h2 className="card-title">Lead theo nguồn</h2>
              <StatusBars rows={Object.keys(LEAD_SOURCE_LABEL).map((code) => ({ label: LEAD_SOURCE_LABEL[code], value: data.bySource[code] ?? 0 }))} />
              <p className="muted small">Lịch hẹn sắp tới: {formatNumber(data.upcomingAppointments)}</p>
            </section>
          </div>
          <section className="card card-flush" style={{ marginTop: 16 }}>
            <h2 className="card-title" style={{ padding: '16px 16px 0' }}>
              Theo nhân viên
            </h2>
            {data.staff.length === 0 ? (
              <Empty>Chưa có nhân viên Sales. Tạo tài khoản ở mục Nhân sự & phân quyền.</Empty>
            ) : (
              <div className="table-scroll">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Nhân viên</th>
                      <th className="num">Được giao</th>
                      <th className="num">Đang xử lý</th>
                      <th className="num">Thành công</th>
                      <th className="num">Thất bại</th>
                      <th className="num">Phản hồi đầu (TB)</th>
                      <th className="num">Đã dẫn xem</th>
                      <th className="num">Giá trị hoàn tất</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.staff.map((row) => (
                      <tr key={row.staff.id}>
                        <td>
                          <Link to={`/lead?assigneeId=${row.staff.id}`}>{row.staff.displayName ?? '—'}</Link>
                        </td>
                        <td className="num">{formatNumber(row.assigned)}</td>
                        <td className="num">{formatNumber(row.open)}</td>
                        <td className="num">{formatNumber(row.won)}</td>
                        <td className="num">{formatNumber(row.lost)}</td>
                        <td className="num">{row.avgFirstResponseHours === null ? '—' : `${row.avgFirstResponseHours.toFixed(1)} giờ`}</td>
                        <td className="num">{formatNumber(row.appointmentsCompleted)}</td>
                        <td className="num">{formatPrice(row.dealsCompletedValue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </>
  );
}
