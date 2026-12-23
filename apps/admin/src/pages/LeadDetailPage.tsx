import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Field, FormDialog } from '../components/Modal';
import { Badge, ErrorBox, Loading, PageHeader } from '../components/ui';
import {
  ACTIVITY_LABEL,
  APPOINTMENT_STATUS_LABEL,
  APPOINTMENT_STATUS_TONE,
  DEAL_STATUS_LABEL,
  DEAL_STATUS_TONE,
  DEAL_TRANSITIONS,
  formatDateTime,
  formatPrice,
  fromVietnamLocalInput,
  LEAD_SOURCE_LABEL,
  LEAD_STATUS_LABEL,
  LEAD_STATUS_TONE,
  LEAD_TRANSITIONS,
  parseMoney,
  toVietnamLocalInput,
  TRANSACTION_LABEL,
} from '../lib/format';
import { isManager } from '../lib/roles';
import { useCurrentUser } from '../lib/session';
import type { Activity, Appointment, Deal, LeadDetail, StaffMember } from '../lib/types';
import { useAction } from '../lib/useAction';
import { useApi } from '../lib/useApi';

type Dialog = 'status' | 'assign' | 'appointment' | 'deal' | null;

export function LeadDetailPage() {
  const { leadId = '' } = useParams();
  const me = useCurrentUser();
  const manager = isManager(me);
  const { data: lead, error, loading, reload } = useApi<LeadDetail>(`/crm/leads/${leadId}`);
  const staff = useApi<{ items: StaffMember[] }>('/crm/staff');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (loading && !lead) return <Loading />;
  if (!lead)
    return (
      <>
        <PageHeader title="Lead" />
        <ErrorBox error={error} onRetry={reload} />
        <Link to="/lead">← Về danh sách Lead</Link>
      </>
    );

  const closed = lead.status === 'WON' || lead.status === 'LOST';
  const done = (message: string) => {
    setDialog(null);
    setNotice(message);
    reload();
  };

  return (
    <>
      <PageHeader
        title={lead.contact.fullName}
        description={`${LEAD_SOURCE_LABEL[lead.source] ?? lead.source} · tạo lúc ${formatDateTime(lead.createdAt)}`}
        actions={<Badge tone={LEAD_STATUS_TONE[lead.status]}>{LEAD_STATUS_LABEL[lead.status]}</Badge>}
      />
      {notice ? (
        <div className="alert alert-success" role="status">
          {notice}
        </div>
      ) : null}
      <ErrorBox error={error} onRetry={reload} />
      <div className="actions-bar">
        {(LEAD_TRANSITIONS[lead.status] ?? []).length > 0 ? (
          <button type="button" className="btn btn-primary" onClick={() => setDialog('status')}>
            Chuyển trạng thái
          </button>
        ) : null}
        {manager && !closed ? (
          <button type="button" className="btn" onClick={() => setDialog('assign')}>
            {lead.assignee ? 'Đổi người phụ trách' : 'Phân công Sales'}
          </button>
        ) : null}
        {!closed ? (
          <button type="button" className="btn" onClick={() => setDialog('appointment')}>
            Hẹn xem nhà
          </button>
        ) : null}
        {lead.status !== 'LOST' && lead.status !== 'WON' ? (
          <button type="button" className="btn" onClick={() => setDialog('deal')}>
            Ghi nhận giao dịch
          </button>
        ) : null}
      </div>
      <div className="lead-layout">
        <div className="stack">
          <ActivityComposer leadId={lead.id} disabled={closed} onDone={() => done('Đã lưu hoạt động chăm sóc.')} />
          <section className="card">
            <h2 className="card-title">Lịch sử chăm sóc</h2>
            <Timeline items={lead.activities} />
          </section>
        </div>
        <div className="stack">
          <section className="card">
            <h2 className="card-title">Thông tin khách</h2>
            <dl className="details">
              <div>
                <dt>Điện thoại</dt>
                <dd>
                  <a href={`tel:${lead.contact.phone}`}>{lead.contact.phone}</a>
                </dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{lead.contact.email ?? '—'}</dd>
              </div>
              <div>
                <dt>Nhu cầu</dt>
                <dd>{lead.interest ?? '—'}</dd>
              </div>
              <div>
                <dt>Tin quan tâm</dt>
                <dd>{lead.listing ? `${lead.listing.code ?? ''} ${lead.listing.title ?? ''}`.trim() || lead.listing.id : '—'}</dd>
              </div>
              <div>
                <dt>Muốn liên hệ</dt>
                <dd>{lead.preferredSchedule ?? '—'}</dd>
              </div>
              <div>
                <dt>Lời nhắn</dt>
                <dd className="pre">{lead.message ?? '—'}</dd>
              </div>
              <div>
                <dt>Phụ trách</dt>
                <dd>{lead.assignee?.displayName ?? 'Chưa phân công'}</dd>
              </div>
              <div>
                <dt>Liên hệ lần đầu</dt>
                <dd>{formatDateTime(lead.firstContactedAt)}</dd>
              </div>
              {lead.lostReason ? (
                <div>
                  <dt>Lý do thất bại</dt>
                  <dd>{lead.lostReason}</dd>
                </div>
              ) : null}
              <div>
                <dt>Đồng ý liên hệ</dt>
                <dd className="small muted">
                  {lead.consentVersion} · {formatDateTime(lead.consentedAt)}
                </dd>
              </div>
            </dl>
          </section>
          <section className="card">
            <h2 className="card-title">Lịch hẹn</h2>
            <AppointmentList items={lead.appointments} onChanged={() => done('Đã cập nhật lịch hẹn.')} />
          </section>
          <section className="card">
            <h2 className="card-title">Giao dịch</h2>
            <DealList items={lead.deals} onChanged={() => done('Đã cập nhật giao dịch.')} />
          </section>
        </div>
      </div>

      <StatusDialog open={dialog === 'status'} lead={lead} onClose={() => setDialog(null)} onDone={() => done('Đã chuyển trạng thái Lead.')} />
      <AssignDialog open={dialog === 'assign'} lead={lead} staff={staff.data?.items ?? []} onClose={() => setDialog(null)} onDone={() => done('Đã cập nhật phân công và gửi thông báo cho nhân viên.')} />
      <AppointmentDialog
        open={dialog === 'appointment'}
        lead={lead}
        staff={manager ? (staff.data?.items ?? []) : []}
        onClose={() => setDialog(null)}
        onDone={() => done('Đã tạo lịch hẹn xem nhà.')}
      />
      <DealDialog open={dialog === 'deal'} lead={lead} onClose={() => setDialog(null)} onDone={() => done('Đã ghi nhận giao dịch.')} />
    </>
  );
}

function Timeline({ items }: { items: Activity[] }) {
  if (items.length === 0) return <p className="muted">Chưa có hoạt động.</p>;
  return (
    <ol className="timeline">
      {items.map((item) => (
        <li key={item.id} className={`t-${item.type}`}>
          <div className="meta">
            {ACTIVITY_LABEL[item.type] ?? item.type} · {item.actor?.displayName ?? 'Hệ thống'} · {formatDateTime(item.createdAt)}
          </div>
          {item.type === 'STATUS_CHANGE' ? (
            <div>
              {item.fromStatus ? LEAD_STATUS_LABEL[item.fromStatus] : '—'} → <strong>{item.toStatus ? LEAD_STATUS_LABEL[item.toStatus] : '—'}</strong>
            </div>
          ) : null}
          {item.body ? <div className="pre">{item.body}</div> : null}
        </li>
      ))}
    </ol>
  );
}

function ActivityComposer({ leadId, disabled, onDone }: { leadId: string; disabled: boolean; onDone(): void }) {
  const { run, busy, error } = useAction();
  const [type, setType] = useState<'NOTE' | 'CALL'>('CALL');
  const [body, setBody] = useState('');

  async function save() {
    if (await run(`/crm/leads/${leadId}/activities`, 'POST', { type, body })) {
      setBody('');
      onDone();
    }
  }

  return (
    <form
      className="card"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <h2 className="card-title">Ghi hoạt động chăm sóc</h2>
      {disabled ? <p className="muted small">Lead đã đóng. Mở lại Lead (chuyển trạng thái) để tiếp tục chăm sóc.</p> : null}
      <div className="row">
        <select value={type} onChange={(event) => setType(event.target.value as 'NOTE' | 'CALL')} aria-label="Loại hoạt động" disabled={disabled}>
          <option value="CALL">Cuộc gọi</option>
          <option value="NOTE">Ghi chú tư vấn</option>
        </select>
      </div>
      <Field label="Nội dung" hint="Cuộc gọi đầu tiên tự chuyển Lead sang “Đã liên hệ”.">
        <textarea required minLength={2} maxLength={2000} value={body} onChange={(event) => setBody(event.target.value)} disabled={disabled} />
      </Field>
      <ErrorBox error={error} />
      <button type="submit" className="btn btn-primary" disabled={busy || disabled}>
        {busy ? 'Đang lưu…' : 'Lưu hoạt động'}
      </button>
    </form>
  );
}

function AppointmentList({ items, onChanged }: { items: Appointment[]; onChanged(): void }) {
  const [editing, setEditing] = useState<Appointment | null>(null);
  if (items.length === 0) return <p className="muted">Chưa có lịch hẹn.</p>;
  return (
    <>
      <ul className="mini-list">
        {items.map((item) => (
          <li key={item.id}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <strong>{formatDateTime(item.scheduledAt)}</strong>
              <Badge tone={APPOINTMENT_STATUS_TONE[item.status]}>{APPOINTMENT_STATUS_LABEL[item.status]}</Badge>
            </div>
            <div className="small">
              {item.location} · {item.durationMinutes} phút · {item.staff.displayName ?? '—'}
            </div>
            {item.note ? <div className="small muted pre">{item.note}</div> : null}
            {item.outcome ? <div className="small pre">Kết quả: {item.outcome}</div> : null}
            {item.status === 'SCHEDULED' ? (
              <button type="button" className="link small" onClick={() => setEditing(item)}>
                Cập nhật kết quả
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      <AppointmentOutcomeDialog
        appointment={editing}
        onClose={() => setEditing(null)}
        onDone={() => {
          setEditing(null);
          onChanged();
        }}
      />
    </>
  );
}

export function AppointmentOutcomeDialog({ appointment, onClose, onDone }: { appointment: Appointment | null; onClose(): void; onDone(): void }) {
  const { run, busy, error, reset } = useAction();
  const [status, setStatus] = useState('COMPLETED');
  const [outcome, setOutcome] = useState('');
  return (
    <FormDialog
      open={appointment !== null}
      title="Kết quả lịch hẹn"
      submitLabel="Lưu"
      busy={busy}
      error={error}
      onClose={() => {
        reset();
        onClose();
      }}
      onSubmit={async () => {
        if (!appointment) return;
        if (await run(`/crm/appointments/${appointment.id}`, 'PATCH', { status, outcome: outcome.trim() || undefined })) {
          setOutcome('');
          onDone();
        }
      }}
    >
      <Field label="Kết quả">
        <select value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="COMPLETED">Đã xem nhà</option>
          <option value="NO_SHOW">Khách không đến</option>
          <option value="CANCELLED">Hủy lịch</option>
        </select>
      </Field>
      <Field label={status === 'COMPLETED' ? 'Nhận xét của khách *' : 'Ghi chú'}>
        <textarea required={status === 'COMPLETED'} maxLength={1000} value={outcome} onChange={(event) => setOutcome(event.target.value)} />
      </Field>
    </FormDialog>
  );
}

function DealList({ items, onChanged }: { items: Deal[]; onChanged(): void }) {
  const [editing, setEditing] = useState<Deal | null>(null);
  if (items.length === 0) return <p className="muted">Chưa có giao dịch.</p>;
  return (
    <>
      <ul className="mini-list">
        {items.map((item) => (
          <li key={item.id}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <strong>
                {TRANSACTION_LABEL[item.transactionType]} · {formatPrice(item.agreedPrice, item.transactionType === 'RENT' ? 'PER_MONTH' : 'TOTAL')}
              </strong>
              <Badge tone={DEAL_STATUS_TONE[item.status]}>{DEAL_STATUS_LABEL[item.status]}</Badge>
            </div>
            <div className="small">
              Cọc: {item.depositAmount === null ? '—' : formatPrice(item.depositAmount)} · Hoa hồng: {item.commissionAmount === null ? '—' : formatPrice(item.commissionAmount)}
            </div>
            <div className="small muted">
              {item.staff.displayName ?? '—'} · {formatDateTime(item.createdAt)}
            </div>
            {(DEAL_TRANSITIONS[item.status] ?? []).length > 0 ? (
              <button type="button" className="link small" onClick={() => setEditing(item)}>
                Cập nhật trạng thái
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      <DealStatusDialog
        deal={editing}
        onClose={() => setEditing(null)}
        onDone={() => {
          setEditing(null);
          onChanged();
        }}
      />
    </>
  );
}

export function DealStatusDialog({ deal, onClose, onDone }: { deal: Deal | null; onClose(): void; onDone(): void }) {
  const { run, busy, error, reset } = useAction();
  const options = deal ? (DEAL_TRANSITIONS[deal.status] ?? []) : [];
  const [status, setStatus] = useState('');
  const [note, setNote] = useState('');
  const chosen = status && options.includes(status) ? status : (options[0] ?? '');
  return (
    <FormDialog
      open={deal !== null}
      title="Trạng thái giao dịch"
      submitLabel="Lưu"
      busy={busy}
      error={error}
      onClose={() => {
        reset();
        onClose();
      }}
      onSubmit={async () => {
        if (!deal || !chosen) return;
        if (await run(`/crm/deals/${deal.id}`, 'PATCH', { status: chosen, note: note.trim() || undefined })) {
          setNote('');
          setStatus('');
          onDone();
        }
      }}
    >
      <Field label="Trạng thái mới" hint="Hoàn tất giao dịch sẽ chuyển Lead sang “Thành công”.">
        <select value={chosen} onChange={(event) => setStatus(event.target.value)}>
          {options.map((code) => (
            <option key={code} value={code}>
              {DEAL_STATUS_LABEL[code]}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Ghi chú">
        <textarea maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} />
      </Field>
    </FormDialog>
  );
}

function StatusDialog({ open, lead, onClose, onDone }: { open: boolean; lead: LeadDetail; onClose(): void; onDone(): void }) {
  const { run, busy, error, reset } = useAction();
  const options = LEAD_TRANSITIONS[lead.status] ?? [];
  const [status, setStatus] = useState('');
  const [note, setNote] = useState('');
  const [lostReason, setLostReason] = useState('');
  const chosen = status && options.includes(status) ? status : (options[0] ?? '');
  return (
    <FormDialog
      open={open}
      title="Chuyển trạng thái Lead"
      submitLabel="Xác nhận"
      busy={busy}
      error={error}
      onClose={() => {
        reset();
        onClose();
      }}
      onSubmit={async () => {
        const body = { status: chosen, note: note.trim() || undefined, lostReason: chosen === 'LOST' ? lostReason.trim() || undefined : undefined };
        if (await run(`/crm/leads/${lead.id}/status`, 'POST', body)) {
          setNote('');
          setLostReason('');
          setStatus('');
          onDone();
        }
      }}
    >
      <Field label="Trạng thái mới">
        <select value={chosen} onChange={(event) => setStatus(event.target.value)}>
          {options.map((code) => (
            <option key={code} value={code}>
              {LEAD_STATUS_LABEL[code]}
            </option>
          ))}
        </select>
      </Field>
      {chosen === 'LOST' ? (
        <Field label="Lý do thất bại *">
          <input required maxLength={255} value={lostReason} onChange={(event) => setLostReason(event.target.value)} />
        </Field>
      ) : null}
      <Field label="Ghi chú">
        <textarea maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} />
      </Field>
    </FormDialog>
  );
}

function AssignDialog({ open, lead, staff, onClose, onDone }: { open: boolean; lead: LeadDetail; staff: StaffMember[]; onClose(): void; onDone(): void }) {
  const { run, busy, error, reset } = useAction();
  const [assigneeId, setAssigneeId] = useState('');
  const chosen = assigneeId || lead.assignee?.id || '';
  return (
    <FormDialog
      open={open}
      title="Phân công Sales"
      submitLabel="Lưu phân công"
      busy={busy}
      error={error}
      onClose={() => {
        reset();
        onClose();
      }}
      onSubmit={async () => {
        if (await run(`/crm/leads/${lead.id}/assign`, 'POST', { assigneeId: chosen || null })) {
          setAssigneeId('');
          onDone();
        }
      }}
    >
      <Field label="Nhân viên phụ trách" hint="Nhân viên được giao sẽ nhận thông báo trong ứng dụng.">
        <select value={chosen} onChange={(event) => setAssigneeId(event.target.value)}>
          <option value="">— Bỏ phân công —</option>
          {staff.map((person) => (
            <option key={person.id} value={person.id}>
              {person.displayName}
            </option>
          ))}
        </select>
      </Field>
    </FormDialog>
  );
}

function AppointmentDialog({ open, lead, staff, onClose, onDone }: { open: boolean; lead: LeadDetail; staff: StaffMember[]; onClose(): void; onDone(): void }) {
  const { run, busy, error, reset } = useAction();
  const tomorrow = new Date(Date.now() + 24 * 3_600_000);
  tomorrow.setUTCMinutes(0, 0, 0);
  const [form, setForm] = useState({ scheduledAt: toVietnamLocalInput(tomorrow), durationMinutes: '', location: '', note: '', staffId: '' });
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));
  return (
    <FormDialog
      open={open}
      title="Hẹn xem nhà"
      submitLabel="Tạo lịch hẹn"
      busy={busy}
      error={error}
      onClose={() => {
        reset();
        onClose();
      }}
      onSubmit={async () => {
        const body = {
          scheduledAt: fromVietnamLocalInput(form.scheduledAt),
          location: form.location,
          ...(form.durationMinutes ? { durationMinutes: Number(form.durationMinutes) } : {}),
          ...(form.note.trim() ? { note: form.note } : {}),
          ...(form.staffId ? { staffId: form.staffId } : {}),
          ...(lead.listing ? { listingId: lead.listing.id } : {}),
        };
        if (await run(`/crm/leads/${lead.id}/appointments`, 'POST', body)) onDone();
      }}
    >
      <Field label="Thời gian (giờ Việt Nam) *">
        <input type="datetime-local" required value={form.scheduledAt} onChange={set('scheduledAt')} />
      </Field>
      <Field label="Địa điểm gặp *" hint="Địa chỉ dẫn khách xem nhà hoặc văn phòng. Không gửi cho khách thông tin liên hệ chủ nhà.">
        <input required minLength={3} maxLength={255} value={form.location} onChange={set('location')} />
      </Field>
      <Field label="Thời lượng (phút)" hint="Bỏ trống để dùng mặc định trong Cài đặt.">
        <input type="number" min={15} max={480} step={15} value={form.durationMinutes} onChange={set('durationMinutes')} />
      </Field>
      {staff.length > 0 ? (
        <Field label="Nhân viên dẫn khách">
          <select value={form.staffId} onChange={set('staffId')}>
            <option value="">Người phụ trách Lead</option>
            {staff.map((person) => (
              <option key={person.id} value={person.id}>
                {person.displayName}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
      <Field label="Ghi chú">
        <textarea maxLength={1000} value={form.note} onChange={set('note')} />
      </Field>
    </FormDialog>
  );
}

function DealDialog({ open, lead, onClose, onDone }: { open: boolean; lead: LeadDetail; onClose(): void; onDone(): void }) {
  const { run, busy, error, reset } = useAction();
  const [form, setForm] = useState({ transactionType: 'SALE', agreedPrice: '', depositAmount: '', commissionAmount: '', note: '' });
  const [invalid, setInvalid] = useState<string | null>(null);
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));
  return (
    <FormDialog
      open={open}
      title="Ghi nhận giao dịch"
      submitLabel="Lưu giao dịch"
      busy={busy}
      error={error}
      onClose={() => {
        reset();
        setInvalid(null);
        onClose();
      }}
      onSubmit={async () => {
        const agreed = parseMoney(form.agreedPrice);
        const deposit = parseMoney(form.depositAmount);
        const commission = parseMoney(form.commissionAmount);
        if (agreed === null || Number.isNaN(agreed) || Number.isNaN(deposit) || Number.isNaN(commission)) {
          setInvalid('Số tiền chỉ gồm chữ số (có thể dùng dấu chấm phân cách).');
          return;
        }
        if (deposit !== null && deposit > agreed) {
          setInvalid('Tiền cọc không được lớn hơn giá chốt.');
          return;
        }
        setInvalid(null);
        const body = {
          transactionType: form.transactionType,
          agreedPrice: agreed,
          ...(deposit !== null ? { depositAmount: deposit } : {}),
          ...(commission !== null ? { commissionAmount: commission } : {}),
          ...(form.note.trim() ? { note: form.note } : {}),
          ...(lead.listing ? { listingId: lead.listing.id } : {}),
        };
        if (await run(`/crm/leads/${lead.id}/deals`, 'POST', body)) onDone();
      }}
    >
      <p className="muted small">Ghi nhận đơn giản cho Business Demo: đặt cọc → ký hợp đồng → hoàn tất. Không thay cho hợp đồng giấy.</p>
      {invalid ? (
        <div className="alert alert-error" role="alert">
          {invalid}
        </div>
      ) : null}
      <div className="form-grid">
        <Field label="Loại giao dịch">
          <select value={form.transactionType} onChange={set('transactionType')}>
            <option value="SALE">Mua bán</option>
            <option value="RENT">Cho thuê</option>
          </select>
        </Field>
        <Field label={form.transactionType === 'RENT' ? 'Giá thuê chốt (đ/tháng) *' : 'Giá chốt (đ) *'}>
          <input required inputMode="numeric" value={form.agreedPrice} onChange={set('agreedPrice')} placeholder="2.500.000.000" />
        </Field>
        <Field label="Tiền đặt cọc (đ)">
          <input inputMode="numeric" value={form.depositAmount} onChange={set('depositAmount')} />
        </Field>
        <Field label="Hoa hồng doanh nghiệp (đ)">
          <input inputMode="numeric" value={form.commissionAmount} onChange={set('commissionAmount')} />
        </Field>
        <div className="span-2">
          <Field label="Ghi chú">
            <textarea maxLength={1000} value={form.note} onChange={set('note')} />
          </Field>
        </div>
      </div>
    </FormDialog>
  );
}
