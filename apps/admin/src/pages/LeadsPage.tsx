import { Empty, ErrorBox, Loading, PageHeader, Pager } from '../components/ui';
import { query } from '../lib/api';
import { formatDateTime, LEAD_SOURCE_LABEL, LEAD_STATUS_LABEL } from '../lib/format';
import type { Lead, Page } from '../lib/types';
import { useApi } from '../lib/useApi';
import { useFilters } from '../lib/useFilters';

export function LeadsPage() {
  const { values, page, update } = useFilters(['status', 'source'] as const);
  const { data, error, loading, reload } = useApi<Page<Lead>>(`/crm/leads${query({ ...values, page, pageSize: 20 })}`);

  return (
    <>
      <PageHeader title="Khách hàng (Lead)" description="Yêu cầu tư vấn, xem nhà, bảng giá gửi từ website. Thông tin liên hệ chỉ dành cho nhân viên." />
      <div className="alert alert-info">
        Phân công Sales, pipeline Kanban, ghi chú và lịch sử chăm sóc cần migration CRM mới — đang chờ chủ dự án phê duyệt. Hiện chỉ xem danh sách.
      </div>
      <div className="filters">
        <select value={values.status} onChange={(event) => update({ status: event.target.value })} aria-label="Trạng thái">
          <option value="">Mọi trạng thái</option>
          {Object.entries(LEAD_STATUS_LABEL).map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
        <select value={values.source} onChange={(event) => update({ source: event.target.value })} aria-label="Nguồn">
          <option value="">Mọi nguồn</option>
          {Object.entries(LEAD_SOURCE_LABEL).map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : null}
      {data && data.items.length === 0 ? <Empty>Chưa có lead phù hợp.</Empty> : null}
      {data && data.items.length > 0 ? (
        <div className="card card-flush">
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Khách hàng</th>
                  <th>Nguồn</th>
                  <th>Trạng thái</th>
                  <th>Quan tâm</th>
                  <th>Lời nhắn</th>
                  <th>Gửi lúc</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((lead) => (
                  <tr key={lead.id}>
                    <td>
                      <div className="cell-title">{lead.contact.fullName}</div>
                      <div className="muted small">{[lead.contact.phone, lead.contact.email].filter(Boolean).join(' · ')}</div>
                    </td>
                    <td>{LEAD_SOURCE_LABEL[lead.source] ?? lead.source}</td>
                    <td>{LEAD_STATUS_LABEL[lead.status] ?? lead.status}</td>
                    <td>{lead.interest ?? lead.listingSlug ?? '—'}</td>
                    <td className="pre small">{lead.message ?? '—'}</td>
                    <td>{formatDateTime(lead.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={data.page} totalPages={data.totalPages} totalItems={data.totalItems} onPage={(next) => update({ page: String(next) })} />
        </div>
      ) : null}
    </>
  );
}
