import { type FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Empty, ErrorBox, Loading, PageHeader, Pager } from '../components/ui';
import { query } from '../lib/api';
import { formatDateTime, formatPrice, LISTING_STATUS_LABEL, TRANSACTION_LABEL } from '../lib/format';
import type { AdminListing, ListingStatus, Page } from '../lib/types';
import { useApi } from '../lib/useApi';
import { useFilters } from '../lib/useFilters';

const STATUS_TONE: Partial<Record<ListingStatus, 'good' | 'warning' | 'critical' | 'info'>> = {
  PUBLISHED: 'good',
  PENDING_REVIEW: 'warning',
  CHANGES_REQUESTED: 'info',
  REJECTED: 'critical',
};


export function ListingsPage() {
  const { values, page, update } = useFilters(['q', 'status', 'transactionType'] as const);
  const [search, setSearch] = useState(values.q);
  const { data, error, loading, reload } = useApi<Page<AdminListing>>(`/admin/listings${query({ ...values, page, pageSize: 20 })}`);

  function submit(event: FormEvent) {
    event.preventDefault();
    update({ q: search.trim() });
  }

  return (
    <>
      <PageHeader title="Quản lý tin đăng" description="Mọi tin trong hệ thống, mới cập nhật trước. Duyệt / từ chối thực hiện ở màn Kiểm duyệt." />
      <form className="filters" onSubmit={submit} role="search">
        <input type="search" placeholder="Tìm tiêu đề hoặc mã tin" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Tìm tin" />
        <select value={values.status} onChange={(event) => update({ status: event.target.value })} aria-label="Trạng thái">
          <option value="">Mọi trạng thái</option>
          {Object.entries(LISTING_STATUS_LABEL).map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
        <select value={values.transactionType} onChange={(event) => update({ transactionType: event.target.value })} aria-label="Loại giao dịch">
          <option value="">Bán và cho thuê</option>
          <option value="SALE">Bán</option>
          <option value="RENT">Cho thuê</option>
        </select>
        <button type="submit" className="btn">
          Tìm
        </button>
      </form>
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : null}
      {data && data.items.length === 0 ? <Empty>Không có tin phù hợp.</Empty> : null}
      {data && data.items.length > 0 ? (
        <div className="card card-flush">
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Tin đăng</th>
                  <th>Trạng thái</th>
                  <th className="num">Giá</th>
                  <th className="num">Diện tích</th>
                  <th>Thành viên</th>
                  <th>Cập nhật</th>
                  <th aria-label="Thao tác" />
                </tr>
              </thead>
              <tbody>
                {data.items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div className="cell-title">{item.title || '(Chưa có tiêu đề)'}</div>
                      <div className="muted small">
                        {TRANSACTION_LABEL[item.transactionType]}
                        {item.code ? ` · ${item.code}` : ''} · Bản #{item.revisionNumber}
                      </div>
                    </td>
                    <td>
                      <Badge tone={STATUS_TONE[item.status] ?? 'neutral'}>{LISTING_STATUS_LABEL[item.status]}</Badge>
                    </td>
                    <td className="num">{formatPrice(item.priceAmount, item.priceUnit)}</td>
                    <td className="num">{item.area === null ? '—' : `${item.area} m²`}</td>
                    <td>{item.member.displayName ?? '—'}</td>
                    <td>{formatDateTime(item.updatedAt)}</td>
                    <td className="actions">
                      {item.pendingRevisionId ? (
                        <Link className="btn btn-small btn-primary" to={`/kiem-duyet/${item.pendingRevisionId}`}>
                          Kiểm duyệt
                        </Link>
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
    </>
  );
}
