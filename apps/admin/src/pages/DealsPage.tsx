import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Empty, ErrorBox, Loading, PageHeader, Pager } from '../components/ui';
import { query } from '../lib/api';
import { DEAL_STATUS_LABEL, DEAL_STATUS_TONE, DEAL_TRANSITIONS, formatDateTime, formatPrice, TRANSACTION_LABEL } from '../lib/format';
import { isManager } from '../lib/roles';
import { useCurrentUser } from '../lib/session';
import type { Deal, Page, StaffMember } from '../lib/types';
import { useApi } from '../lib/useApi';
import { useFilters } from '../lib/useFilters';
import { DealStatusDialog } from './LeadDetailPage';

export function DealsPage() {
  const me = useCurrentUser();
  const manager = isManager(me);
  const { values, page, update } = useFilters(['status', 'staffId'] as const);
  const staff = useApi<{ items: StaffMember[] }>(manager ? '/crm/staff' : null);
  const { data, error, loading, reload } = useApi<Page<Deal>>(`/crm/deals${query({ ...values, page, pageSize: 20 })}`);
  const [editing, setEditing] = useState<Deal | null>(null);

  return (
    <>
      <PageHeader title="Giao dịch" description="Kết quả giao dịch ghi nhận từ Lead: đặt cọc, ký hợp đồng, hoàn tất. Ghi nhận mới từ trang chi tiết Lead." />
      <div className="filters">
        <select value={values.status} onChange={(event) => update({ status: event.target.value })} aria-label="Trạng thái">
          <option value="">Mọi trạng thái</option>
          {Object.entries(DEAL_STATUS_LABEL).map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
        {manager ? (
          <select value={values.staffId} onChange={(event) => update({ staffId: event.target.value })} aria-label="Nhân viên">
            <option value="">Mọi nhân viên</option>
            {staff.data?.items.map((person) => (
              <option key={person.id} value={person.id}>
                {person.displayName}
              </option>
            ))}
          </select>
        ) : null}
      </div>
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : null}
      {data && data.items.length === 0 ? <Empty>Chưa có giao dịch.</Empty> : null}
      {data && data.items.length > 0 ? (
        <div className="card card-flush">
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Khách</th>
                  <th>Loại</th>
                  <th className="num">Giá chốt</th>
                  <th className="num">Đặt cọc</th>
                  <th className="num">Hoa hồng</th>
                  <th>Nhân viên</th>
                  <th>Trạng thái</th>
                  <th>Ghi nhận</th>
                  <th className="actions">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((deal) => (
                  <tr key={deal.id}>
                    <td>
                      <Link to={`/lead/${deal.leadId}`}>{deal.contactName}</Link>
                      {deal.listing ? <div className="muted small">{deal.listing.code ?? deal.listing.title}</div> : null}
                    </td>
                    <td>{TRANSACTION_LABEL[deal.transactionType]}</td>
                    <td className="num">{formatPrice(deal.agreedPrice, deal.transactionType === 'RENT' ? 'PER_MONTH' : 'TOTAL')}</td>
                    <td className="num">{deal.depositAmount === null ? '—' : formatPrice(deal.depositAmount)}</td>
                    <td className="num">{deal.commissionAmount === null ? '—' : formatPrice(deal.commissionAmount)}</td>
                    <td>{deal.staff.displayName ?? '—'}</td>
                    <td>
                      <Badge tone={DEAL_STATUS_TONE[deal.status]}>{DEAL_STATUS_LABEL[deal.status]}</Badge>
                    </td>
                    <td className="small">
                      {formatDateTime(deal.createdAt)}
                      {deal.closedAt ? <div className="muted">Đóng: {formatDateTime(deal.closedAt)}</div> : null}
                    </td>
                    <td className="actions">
                      {(DEAL_TRANSITIONS[deal.status] ?? []).length > 0 ? (
                        <button type="button" className="btn btn-small" onClick={() => setEditing(deal)}>
                          Cập nhật
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={data.page} totalPages={data.totalPages} totalItems={data.totalItems} onPage={(next) => update({ page: String(next) })} />
        </div>
      ) : null}
      <DealStatusDialog
        deal={editing}
        onClose={() => setEditing(null)}
        onDone={() => {
          setEditing(null);
          reload();
        }}
      />
    </>
  );
}
