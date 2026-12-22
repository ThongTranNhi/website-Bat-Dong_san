import { Link, useSearchParams } from 'react-router-dom';
import { Badge, Empty, ErrorBox, Loading, PageHeader, Pager } from '../components/ui';
import { query } from '../lib/api';
import { formatDateTime, TRANSACTION_LABEL } from '../lib/format';
import type { Page, QueueItem } from '../lib/types';
import { useApi } from '../lib/useApi';

export function ModerationQueuePage() {
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page')) || 1;
  const { data, error, loading, reload } = useApi<Page<QueueItem>>(`/moderation/revisions${query({ page, pageSize: 20 })}`);

  return (
    <>
      <PageHeader
        title="Kiểm duyệt tin"
        description="Hàng chờ xếp theo thời gian gửi, cũ nhất trước. Mở từng tin để kiểm tra checklist rồi duyệt, từ chối hoặc yêu cầu sửa."
        actions={
          <button type="button" className="btn btn-small" onClick={reload} disabled={loading}>
            Tải lại
          </button>
        }
      />
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : null}
      {data && data.items.length === 0 ? <Empty>Không có tin nào chờ duyệt.</Empty> : null}
      {data && data.items.length > 0 ? (
        <div className="card card-flush">
          <table className="table">
            <thead>
              <tr>
                <th>Tiêu đề</th>
                <th>Loại</th>
                <th>Thành viên</th>
                <th>Gửi lúc</th>
                <th>Ghi chú</th>
                <th aria-label="Thao tác" />
              </tr>
            </thead>
            <tbody>
              {data.items.map((item) => (
                <tr key={item.revisionId}>
                  <td>
                    <Link to={`/kiem-duyet/${item.revisionId}`}>{item.title || '(Chưa có tiêu đề)'}</Link>
                    <div className="muted small">Bản #{item.revisionNumber}</div>
                  </td>
                  <td>{TRANSACTION_LABEL[item.transactionType]}</td>
                  <td>{item.member.displayName ?? '—'}</td>
                  <td>{formatDateTime(item.submittedAt)}</td>
                  <td>{item.isUpdateOfPublishedListing ? <Badge tone="info">Cập nhật tin đang hiển thị</Badge> : <Badge>Tin mới</Badge>}</td>
                  <td className="actions">
                    <Link className="btn btn-small btn-primary" to={`/kiem-duyet/${item.revisionId}`}>
                      Xem & duyệt
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pager page={data.page} totalPages={data.totalPages} totalItems={data.totalItems} onPage={(next) => setParams({ page: String(next) })} />
        </div>
      ) : null}
    </>
  );
}
