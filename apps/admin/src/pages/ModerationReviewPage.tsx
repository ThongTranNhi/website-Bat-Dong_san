import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge, ConfirmDialog, Empty, ErrorBox, Loading, PageHeader } from '../components/ui';
import { ApiError } from '../lib/api';
import { CHECKLIST_LABEL, formatDateTime, formatPrice, LISTING_STATUS_LABEL, REASON_LABEL, TRANSACTION_LABEL } from '../lib/format';
import { useSession } from '../lib/session';
import type { ListingContent, ReviewView } from '../lib/types';
import { useApi } from '../lib/useApi';

const CHECKLIST_CODES = Object.keys(CHECKLIST_LABEL);
const REASON_CODES = Object.keys(REASON_LABEL);

type Action = 'approve' | 'reject' | 'request-changes';

const ACTION_TEXT: Record<Action, { title: string; confirm: string; done: string }> = {
  approve: { title: 'Duyệt tin đăng', confirm: 'Duyệt và công khai', done: 'Đã duyệt tin.' },
  reject: { title: 'Từ chối tin đăng', confirm: 'Từ chối', done: 'Đã từ chối tin.' },
  'request-changes': { title: 'Yêu cầu chỉnh sửa', confirm: 'Gửi yêu cầu sửa', done: 'Đã gửi yêu cầu chỉnh sửa.' },
};

/** Các trường hiển thị công khai, theo thứ tự trên màn kiểm duyệt. */
const PUBLIC_FIELDS: { key: keyof ListingContent; label: string; format?: (content: ListingContent) => string }[] = [
  { key: 'title', label: 'Tiêu đề' },
  { key: 'priceAmount', label: 'Giá', format: (content) => `${formatPrice(content.priceAmount, content.priceUnit)}${content.isNegotiable ? ' (thương lượng)' : ''}` },
  { key: 'area', label: 'Diện tích', format: (content) => (content.area === null ? '—' : `${content.area} m²`) },
  { key: 'publicAddress', label: 'Địa chỉ công khai' },
  { key: 'bedrooms', label: 'Phòng ngủ' },
  { key: 'bathrooms', label: 'Phòng tắm' },
  { key: 'floors', label: 'Số tầng' },
  { key: 'frontage', label: 'Mặt tiền (m)' },
  { key: 'direction', label: 'Hướng' },
  { key: 'legalStatus', label: 'Pháp lý' },
  { key: 'projectName', label: 'Dự án' },
  { key: 'description', label: 'Mô tả' },
];

function show(content: ListingContent, field: (typeof PUBLIC_FIELDS)[number]): string {
  if (field.format) return field.format(content);
  const value = content[field.key];
  return value === null || value === undefined || value === '' ? '—' : String(value);
}

export function ModerationReviewPage() {
  const { revisionId = '' } = useParams();
  const navigate = useNavigate();
  const { request } = useSession();
  const { data, error, loading, reload } = useApi<ReviewView>(`/moderation/revisions/${encodeURIComponent(revisionId)}`);
  const [action, setAction] = useState<Action | null>(null);
  const [checklist, setChecklist] = useState<Record<string, boolean>>({});
  const [reasonCode, setReasonCode] = useState('');
  const [memberFeedback, setMemberFeedback] = useState('');
  const [internalNote, setInternalNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<ApiError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const pending = data?.revision.status === 'SUBMITTED';
  const allPassed = CHECKLIST_CODES.every((code) => checklist[code]);
  const feedbackValid = memberFeedback.trim().length >= 10 && reasonCode !== '';

  function open(next: Action) {
    setAction(next);
    setActionError(null);
  }

  async function submit() {
    if (!action || busy) return;
    setBusy(true);
    setActionError(null);
    const entries = CHECKLIST_CODES.filter((code) => code in checklist).map((code) => ({ code, passed: Boolean(checklist[code]) }));
    const note = internalNote.trim() || undefined;
    const body =
      action === 'approve'
        ? { checklist: CHECKLIST_CODES.map((code) => ({ code, passed: Boolean(checklist[code]) })), internalNote: note }
        : { checklist: entries, reasonCode, memberFeedback: memberFeedback.trim(), internalNote: note };
    try {
      await request(`/moderation/revisions/${encodeURIComponent(revisionId)}/${action}`, { method: 'POST', body });
      setNotice(ACTION_TEXT[action].done);
      setAction(null);
      reload();
    } catch (caught) {
      setActionError(caught instanceof ApiError ? caught : new ApiError(0, null, 'Đã có lỗi xảy ra.'));
    } finally {
      setBusy(false);
    }
  }

  if (loading && !data) return <Loading />;
  if (error && !data) {
    return (
      <>
        <PageHeader title="Kiểm duyệt tin" />
        <ErrorBox error={error} onRetry={reload} />
        <Link to="/kiem-duyet">← Về hàng chờ</Link>
      </>
    );
  }
  if (!data) return null;
  const content = data.revision.content;
  const before = data.publishedRevision?.content ?? null;

  return (
    <>
      <PageHeader
        title={content.title || '(Chưa có tiêu đề)'}
        description={`${TRANSACTION_LABEL[data.listing.transactionType]} · Bản #${data.revision.revisionNumber} · gửi ${formatDateTime(data.revision.submittedAt)} · ${data.member?.displayName ?? 'Thành viên'}`}
        actions={
          <>
            <Badge tone={pending ? 'warning' : 'neutral'}>{pending ? 'Chờ duyệt' : `Bản ${data.revision.status}`}</Badge>
            <Badge>{LISTING_STATUS_LABEL[data.listing.status]}</Badge>
          </>
        }
      />
      {notice ? (
        <div className="alert alert-success" role="status">
          {notice}{' '}
          <button type="button" className="link" onClick={() => navigate('/kiem-duyet')}>
            Về hàng chờ
          </button>
        </div>
      ) : null}

      <div className="grid-2 grid-review">
        <section className="card">
          <h2 className="card-title">Nội dung công khai{before ? ' (so với bản đang hiển thị)' : ''}</h2>
          <dl className="details">
            {PUBLIC_FIELDS.map((field) => {
              const now = show(content, field);
              const old = before ? show(before, field) : null;
              const changed = old !== null && old !== now;
              return (
                <div key={field.key} className={changed ? 'changed' : undefined}>
                  <dt>
                    {field.label}
                    {changed ? <Badge tone="info">Đã đổi</Badge> : null}
                  </dt>
                  <dd className={field.key === 'description' ? 'pre' : undefined}>{now}</dd>
                  {changed ? <dd className="muted small">Trước: {old}</dd> : null}
                </div>
              );
            })}
          </dl>
          <h2 className="card-title">Ảnh ({data.media.length})</h2>
          {data.media.length === 0 ? (
            <p className="muted">Không có ảnh.</p>
          ) : (
            <div className="gallery">
              {data.media.map((media) =>
                media.thumbUrl || media.url ? (
                  <a key={media.id} href={media.url ?? media.thumbUrl ?? '#'} target="_blank" rel="noreferrer noopener">
                    <img src={media.thumbUrl ?? media.url ?? ''} alt="Ảnh tin đăng" loading="lazy" width={160} height={120} />
                  </a>
                ) : null,
              )}
            </div>
          )}
        </section>

        <div className="stack">
          <section className="card card-internal">
            <h2 className="card-title">Thông tin nội bộ (không công khai)</h2>
            <dl className="details">
              <div>
                <dt>Địa chỉ đầy đủ</dt>
                <dd>{content.fullAddress ?? '—'}</dd>
              </div>
              <div>
                <dt>Tọa độ</dt>
                <dd>{content.latitude !== null && content.longitude !== null ? `${content.latitude}, ${content.longitude}` : '—'}</dd>
              </div>
              <div>
                <dt>Chủ nhà</dt>
                <dd>{content.ownerName ?? '—'}</dd>
              </div>
              <div>
                <dt>Điện thoại chủ nhà</dt>
                <dd>{content.ownerPhone ?? '—'}</dd>
              </div>
              <div>
                <dt>Ghi chú cho nhân viên</dt>
                <dd className="pre">{content.noteForStaff ?? '—'}</dd>
              </div>
            </dl>
          </section>

          <section className="card">
            <h2 className="card-title">Quyết định</h2>
            {pending ? (
              <div className="stack">
                <button type="button" className="btn btn-primary btn-block" onClick={() => open('approve')}>
                  Duyệt tin
                </button>
                <button type="button" className="btn btn-block" onClick={() => open('request-changes')}>
                  Yêu cầu chỉnh sửa
                </button>
                <button type="button" className="btn btn-danger btn-block" onClick={() => open('reject')}>
                  Từ chối
                </button>
              </div>
            ) : (
              <p className="muted">Bản này không còn chờ duyệt.</p>
            )}
          </section>

          <section className="card">
            <h2 className="card-title">Lịch sử kiểm duyệt</h2>
            {data.history.length === 0 ? (
              <Empty>Chưa có quyết định nào.</Empty>
            ) : (
              <ol className="timeline">
                {data.history.map((entry) => (
                  <li key={`${entry.revisionNumber}-${entry.decidedAt}`}>
                    <strong>
                      Bản #{entry.revisionNumber}: {entry.decision === 'APPROVED' ? 'Đã duyệt' : entry.decision === 'REJECTED' ? 'Từ chối' : 'Yêu cầu sửa'}
                    </strong>
                    <div className="muted small">
                      {formatDateTime(entry.decidedAt)} · {entry.moderator.displayName ?? 'Nhân viên'}
                    </div>
                    {entry.reasonCode ? <div>Lý do: {REASON_LABEL[entry.reasonCode] ?? entry.reasonCode}</div> : null}
                    {entry.memberFeedback ? <div className="pre">Gửi thành viên: {entry.memberFeedback}</div> : null}
                    {entry.internalNote ? <div className="pre muted">Nội bộ: {entry.internalNote}</div> : null}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={action !== null}
        title={action ? ACTION_TEXT[action].title : ''}
        confirmLabel={action ? ACTION_TEXT[action].confirm : ''}
        tone={action === 'reject' ? 'danger' : 'primary'}
        busy={busy}
        error={actionError}
        confirmDisabled={action === 'approve' ? !allPassed : !feedbackValid}
        onConfirm={() => void submit()}
        onClose={() => setAction(null)}
      >
        <fieldset className="checklist">
          <legend>Checklist kiểm duyệt{action === 'approve' ? ' (bắt buộc đạt tất cả)' : ' (không bắt buộc)'}</legend>
          {CHECKLIST_CODES.map((code) => (
            <label key={code} className="check">
              <input type="checkbox" checked={Boolean(checklist[code])} onChange={(event) => setChecklist((current) => ({ ...current, [code]: event.target.checked }))} />
              {CHECKLIST_LABEL[code]}
            </label>
          ))}
        </fieldset>
        {action !== 'approve' ? (
          <>
            <label className="field">
              <span>Lý do</span>
              <select value={reasonCode} onChange={(event) => setReasonCode(event.target.value)} required>
                <option value="">— Chọn lý do —</option>
                {REASON_CODES.map((code) => (
                  <option key={code} value={code}>
                    {REASON_LABEL[code]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Nội dung gửi thành viên (tối thiểu 10 ký tự)</span>
              <textarea rows={4} maxLength={2000} value={memberFeedback} onChange={(event) => setMemberFeedback(event.target.value)} />
            </label>
          </>
        ) : null}
        <label className="field">
          <span>Ghi chú nội bộ (chỉ nhân viên thấy)</span>
          <textarea rows={2} maxLength={2000} value={internalNote} onChange={(event) => setInternalNote(event.target.value)} />
        </label>
      </ConfirmDialog>
    </>
  );
}
