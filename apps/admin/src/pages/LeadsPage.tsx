import { type FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Field, FormDialog, Tabs } from '../components/Modal';
import { Badge, Empty, ErrorBox, Loading, PageHeader, Pager } from '../components/ui';
import { query } from '../lib/api';
import { formatDateTime, LEAD_SOURCE_LABEL, LEAD_STATUS_LABEL, LEAD_STATUS_TONE } from '../lib/format';
import { isManager } from '../lib/roles';
import { useCurrentUser } from '../lib/session';
import type { BoardColumn, LeadSummary, Page, StaffMember } from '../lib/types';
import { useAction } from '../lib/useAction';
import { useApi } from '../lib/useApi';
import { useFilters } from '../lib/useFilters';

type View = 'list' | 'board';

export function LeadsPage() {
  const me = useCurrentUser();
  const manager = isManager(me);
  const { values, page, update } = useFilters(['q', 'status', 'source', 'assigneeId', 'view'] as const);
  const view: View = values.view === 'board' ? 'board' : 'list';
  const [search, setSearch] = useState(values.q);
  const [creating, setCreating] = useState(false);
  const staff = useApi<{ items: StaffMember[] }>(manager ? '/crm/staff' : null);

  function submit(event: FormEvent) {
    event.preventDefault();
    update({ q: search.trim() });
  }

  return (
    <>
      <PageHeader
        title="Khách hàng (Lead)"
        description={
          manager
            ? 'Yêu cầu tư vấn, xem nhà từ website và Lead nhập tay. Khách chỉ liên hệ doanh nghiệp; thông tin liên hệ chỉ dành cho nhân viên.'
            : 'Lead được giao cho bạn. Ghi lại mọi cuộc gọi, ghi chú tư vấn và lịch hẹn để quản lý theo dõi được.'
        }
        actions={
          manager ? (
            <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
              + Tạo Lead
            </button>
          ) : null
        }
      />
      <div className="toolbar">
        <Tabs<View>
          label="Cách xem"
          value={view}
          options={[
            { value: 'list', label: 'Danh sách' },
            { value: 'board', label: 'Kanban' },
          ]}
          onChange={(next) => update({ view: next === 'board' ? 'board' : '' })}
        />
        <form className="filters" onSubmit={submit} role="search">
          {view === 'list' ? (
            <>
              <input type="search" placeholder="Tên, SĐT, email, nhu cầu" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Tìm Lead" />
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
            </>
          ) : null}
          {manager ? (
            <select value={values.assigneeId} onChange={(event) => update({ assigneeId: event.target.value })} aria-label="Nhân viên phụ trách">
              <option value="">Mọi nhân viên</option>
              {view === 'list' ? <option value="none">Chưa phân công</option> : null}
              {staff.data?.items.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.displayName}
                </option>
              ))}
            </select>
          ) : null}
          {view === 'list' ? (
            <button type="submit" className="btn">
              Tìm
            </button>
          ) : null}
        </form>
      </div>
      {view === 'list' ? (
        <LeadList path={`/crm/leads${query({ q: values.q, status: values.status, source: values.source, assigneeId: values.assigneeId, page, pageSize: 20 })}`} onPage={(next) => update({ page: String(next) })} />
      ) : (
        <LeadBoard path={`/crm/board${query({ assigneeId: values.assigneeId === 'none' ? '' : values.assigneeId })}`} />
      )}
      <CreateLeadDialog open={creating} staff={staff.data?.items ?? []} onClose={() => setCreating(false)} />
    </>
  );
}

function LeadList({ path, onPage }: { path: string; onPage(page: number): void }) {
  const { data, error, loading, reload } = useApi<Page<LeadSummary>>(path);
  return (
    <>
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : null}
      {data && data.items.length === 0 ? <Empty>Chưa có Lead phù hợp.</Empty> : null}
      {data && data.items.length > 0 ? (
        <div className="card card-flush">
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Khách hàng</th>
                  <th>Trạng thái</th>
                  <th>Nhu cầu / tin quan tâm</th>
                  <th>Phụ trách</th>
                  <th>Nguồn</th>
                  <th>Hoạt động gần nhất</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((lead) => (
                  <tr key={lead.id}>
                    <td>
                      <Link className="cell-title" to={`/lead/${lead.id}`}>
                        {lead.contact.fullName}
                      </Link>
                      <div className="muted small">{[lead.contact.phone, lead.contact.email].filter(Boolean).join(' · ')}</div>
                    </td>
                    <td>
                      <Badge tone={LEAD_STATUS_TONE[lead.status]}>{LEAD_STATUS_LABEL[lead.status] ?? lead.status}</Badge>
                    </td>
                    <td className="small">{lead.interest ?? lead.listing?.title ?? lead.listing?.code ?? '—'}</td>
                    <td>{lead.assignee?.displayName ?? <span className="muted">Chưa phân công</span>}</td>
                    <td>{LEAD_SOURCE_LABEL[lead.source] ?? lead.source}</td>
                    <td className="small">{formatDateTime(lead.lastActivityAt ?? lead.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={data.page} totalPages={data.totalPages} totalItems={data.totalItems} onPage={onPage} />
        </div>
      ) : null}
    </>
  );
}

function LeadBoard({ path }: { path: string }) {
  const { data, error, loading, reload } = useApi<{ columns: BoardColumn[] }>(path);
  return (
    <>
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : null}
      {data ? (
        <div className="kanban" aria-label="Pipeline Lead">
          {data.columns.map((column) => (
            <section key={column.status} className="kanban-col" aria-label={LEAD_STATUS_LABEL[column.status]}>
              <div className="kanban-head">
                <span>{LEAD_STATUS_LABEL[column.status]}</span>
                <Badge tone={LEAD_STATUS_TONE[column.status]}>{column.total}</Badge>
              </div>
              {column.items.map((lead) => (
                <Link key={lead.id} to={`/lead/${lead.id}`} className="kanban-card">
                  <strong>{lead.contact.fullName}</strong>
                  <span className="small muted">{lead.interest ?? lead.listing?.title ?? LEAD_SOURCE_LABEL[lead.source]}</span>
                  <span className="small">{lead.assignee?.displayName ?? 'Chưa phân công'}</span>
                  <span className="small muted">{formatDateTime(lead.lastActivityAt ?? lead.createdAt)}</span>
                </Link>
              ))}
              {column.total > column.items.length ? <div className="kanban-more">+{column.total - column.items.length} Lead khác — xem ở Danh sách</div> : null}
            </section>
          ))}
        </div>
      ) : null}
    </>
  );
}

const EMPTY_LEAD = { fullName: '', phone: '', email: '', interest: '', preferredSchedule: '', message: '', assigneeId: '' };

function CreateLeadDialog({ open, staff, onClose }: { open: boolean; staff: StaffMember[]; onClose(): void }) {
  const navigate = useNavigate();
  const { run, busy, error, reset } = useAction();
  const [form, setForm] = useState(EMPTY_LEAD);
  const set = (key: keyof typeof EMPTY_LEAD) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));

  async function save() {
    const body = Object.fromEntries(Object.entries(form).filter(([, value]) => value.trim() !== ''));
    const created = await run<{ id: string }>('/crm/leads', 'POST', body);
    if (created) {
      setForm(EMPTY_LEAD);
      onClose();
      navigate(`/lead/${created.id}`);
    }
  }

  return (
    <FormDialog
      open={open}
      title="Tạo Lead thủ công"
      submitLabel="Tạo Lead"
      busy={busy}
      error={error}
      wide
      onSubmit={() => void save()}
      onClose={() => {
        reset();
        onClose();
      }}
    >
      <p className="muted small">Dùng khi khách gọi hotline hoặc đến văn phòng và đồng ý để doanh nghiệp liên hệ lại.</p>
      <div className="form-grid">
        <Field label="Họ tên khách *">
          <input required maxLength={100} value={form.fullName} onChange={set('fullName')} />
        </Field>
        <Field label="Số điện thoại *">
          <input required inputMode="tel" maxLength={20} value={form.phone} onChange={set('phone')} />
        </Field>
        <Field label="Email">
          <input type="email" maxLength={254} value={form.email} onChange={set('email')} />
        </Field>
        <Field label="Phân công cho">
          <select value={form.assigneeId} onChange={set('assigneeId')}>
            <option value="">Chưa phân công</option>
            {staff.map((person) => (
              <option key={person.id} value={person.id}>
                {person.displayName}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Nhu cầu">
          <input maxLength={255} placeholder="VD: Căn hộ 2PN Quận 7, dưới 4 tỷ" value={form.interest} onChange={set('interest')} />
        </Field>
        <Field label="Thời gian khách muốn liên hệ">
          <input maxLength={120} value={form.preferredSchedule} onChange={set('preferredSchedule')} />
        </Field>
        <div className="span-2">
          <Field label="Ghi chú">
            <textarea maxLength={2000} value={form.message} onChange={set('message')} />
          </Field>
        </div>
      </div>
    </FormDialog>
  );
}
