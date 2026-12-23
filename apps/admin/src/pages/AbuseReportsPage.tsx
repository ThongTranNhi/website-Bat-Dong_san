import { useState } from 'react';
import { Field, FormDialog } from '../components/Modal';
import { Badge, Empty, ErrorBox, Loading, PageHeader, Pager } from '../components/ui';
import { query } from '../lib/api';
import { ABUSE_REASON_LABEL, ABUSE_STATUS_LABEL, ABUSE_STATUS_TONE, formatDateTime, LISTING_STATUS_LABEL } from '../lib/format';
import type { AbuseReport, ListingStatus, Page } from '../lib/types';
import { useAction } from '../lib/useAction';
import { useApi } from '../lib/useApi';
import { useFilters } from '../lib/useFilters';

export function AbuseReportsPage() {
  const { values, page, update } = useFilters(['status'] as const);
  const status = values.status || 'OPEN';
  const { data, error, loading, reload } = useApi<Page<AbuseReport> & { open: number }>(`/admin/abuse-reports${query({ status: status === 'ALL' ? '' : status, page, pageSize: 20 })}`);
  const [target, setTarget] = useState<AbuseReport | null>(null);
  const [decision, setDecision] = useState<'RESOLVED' | 'DISMISSED'>('RESOLVED');
  const [note, setNote] = useState('');
  const action = useAction();
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <>
      <PageHeader
        title="Báo cáo vi phạm"
        description={`Khách báo cáo tin đăng sai, đã bán, lừa đảo… ${data ? `· ${data.open} báo cáo đang chờ xử lý` : ''}`}
      />
      <div className="alert alert-info">
        Đóng báo cáo không tự động ẩn tin. Nếu tin vi phạm, mở “Quản lý tin đăng” hoặc liên hệ thành viên, rồi đánh dấu “Đã xử lý”.
      </div>
      {notice ? (
        <div className="alert alert-success" role="status">
          {notice}
        </div>
      ) : null}
      <div className="filters">
        <select value={status} onChange={(event) => update({ status: event.target.value === 'OPEN' ? '' : event.target.value })} aria-label="Trạng thái">
          {Object.entries(ABUSE_STATUS_LABEL).map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
          <option value="ALL">Tất cả</option>
        </select>
      </div>
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : null}
      {data && data.items.length === 0 ? <Empty>Không có báo cáo.</Empty> : null}
      {data && data.items.length > 0 ? (
        <div className="card card-flush">
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Tin đăng</th>
                  <th>Lý do</th>
                  <th>Chi tiết</th>
                  <th>Gửi lúc</th>
                  <th>Trạng thái</th>
                  <th className="actions">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((report) => (
                  <tr key={report.id}>
                    <td>
                      <div className="cell-title">{report.listing.title ?? report.listing.code ?? report.listing.id}</div>
                      <div className="muted small">
                        {report.listing.code ?? ''} · {LISTING_STATUS_LABEL[report.listing.status as ListingStatus] ?? report.listing.status}
                      </div>
                    </td>
                    <td>{ABUSE_REASON_LABEL[report.reason] ?? report.reason}</td>
                    <td className="small pre">{report.detail ?? '—'}</td>
                    <td className="small">{formatDateTime(report.createdAt)}</td>
                    <td>
                      <Badge tone={ABUSE_STATUS_TONE[report.status]}>{ABUSE_STATUS_LABEL[report.status]}</Badge>
                      {report.handledBy ? (
                        <div className="muted small">
                          {report.handledBy.displayName} · {formatDateTime(report.handledAt)}
                        </div>
                      ) : null}
                      {report.resolutionNote ? <div className="small pre">{report.resolutionNote}</div> : null}
                    </td>
                    <td className="actions">
                      {report.status === 'OPEN' ? (
                        <button type="button" className="btn btn-small" onClick={() => setTarget(report)}>
                          Xử lý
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
      <FormDialog
        open={target !== null}
        title="Xử lý báo cáo"
        submitLabel="Đóng báo cáo"
        busy={action.busy}
        error={action.error}
        onClose={() => {
          action.reset();
          setTarget(null);
        }}
        onSubmit={async () => {
          if (!target) return;
          if (await action.run(`/admin/abuse-reports/${target.id}/resolve`, 'POST', { status: decision, note: note.trim() || undefined })) {
            setNotice(decision === 'RESOLVED' ? 'Đã đánh dấu báo cáo là đã xử lý.' : 'Đã đánh dấu báo cáo là không vi phạm.');
            setTarget(null);
            setNote('');
            reload();
          }
        }}
      >
        <Field label="Kết luận">
          <select value={decision} onChange={(event) => setDecision(event.target.value as 'RESOLVED' | 'DISMISSED')}>
            <option value="RESOLVED">Có vi phạm — đã xử lý</option>
            <option value="DISMISSED">Không vi phạm</option>
          </select>
        </Field>
        <Field label="Ghi chú nội bộ">
          <textarea maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>
      </FormDialog>
    </>
  );
}
