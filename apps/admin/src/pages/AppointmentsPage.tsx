import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Tabs } from '../components/Modal';
import { Badge, Empty, ErrorBox, Loading, PageHeader, Pager } from '../components/ui';
import { query } from '../lib/api';
import { APPOINTMENT_STATUS_LABEL, APPOINTMENT_STATUS_TONE, formatDay, formatTime } from '../lib/format';
import { isManager } from '../lib/roles';
import { useCurrentUser } from '../lib/session';
import type { Appointment, Page, StaffMember } from '../lib/types';
import { useApi } from '../lib/useApi';
import { useFilters } from '../lib/useFilters';
import { AppointmentOutcomeDialog } from './LeadDetailPage';

type Range = 'upcoming' | 'week' | 'past';
const DAY = 24 * 3_600_000;

/** Khoảng thời gian theo lựa chọn; làm tròn về đầu giờ để URL ổn định giữa các lần render. */
function rangeOf(range: Range): { from?: string; to?: string } {
  const hour = new Date();
  hour.setMinutes(0, 0, 0);
  const now = hour.getTime();
  if (range === 'week') return { from: new Date(now).toISOString(), to: new Date(now + 7 * DAY).toISOString() };
  if (range === 'past') return { from: new Date(now - 30 * DAY).toISOString(), to: new Date(now).toISOString() };
  return { from: new Date(now).toISOString() };
}

export function AppointmentsPage() {
  const me = useCurrentUser();
  const manager = isManager(me);
  const { values, page, update } = useFilters(['range', 'status', 'staffId'] as const);
  const range: Range = values.range === 'week' || values.range === 'past' ? values.range : 'upcoming';
  const staff = useApi<{ items: StaffMember[] }>(manager ? '/crm/staff' : null);
  const [editing, setEditing] = useState<Appointment | null>(null);
  const { data, error, loading, reload } = useApi<Page<Appointment>>(
    `/crm/appointments${query({ ...rangeOf(range), status: values.status, staffId: values.staffId, page, pageSize: 50 })}`,
  );

  const groups = new Map<string, Appointment[]>();
  for (const item of data?.items ?? []) {
    const day = formatDay(item.scheduledAt);
    groups.set(day, [...(groups.get(day) ?? []), item]);
  }

  return (
    <>
      <PageHeader
        title="Lịch hẹn"
        description={manager ? 'Lịch dẫn khách xem nhà của toàn đội Sales. Tạo lịch hẹn từ trang chi tiết Lead.' : 'Lịch dẫn khách xem nhà của bạn. Tạo lịch hẹn từ trang chi tiết Lead.'}
      />
      <div className="toolbar">
        <Tabs<Range>
          label="Khoảng thời gian"
          value={range}
          options={[
            { value: 'upcoming', label: 'Sắp tới' },
            { value: 'week', label: '7 ngày tới' },
            { value: 'past', label: '30 ngày qua' },
          ]}
          onChange={(next) => update({ range: next === 'upcoming' ? '' : next })}
        />
        <div className="filters">
          <select value={values.status} onChange={(event) => update({ status: event.target.value })} aria-label="Trạng thái">
            <option value="">Mọi trạng thái</option>
            {Object.entries(APPOINTMENT_STATUS_LABEL).map(([code, label]) => (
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
      </div>
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : null}
      {data && data.items.length === 0 ? <Empty>Không có lịch hẹn trong khoảng này.</Empty> : null}
      {[...groups].map(([day, items]) => (
        <section key={day} className="day-group">
          <h2 className="day-title">{day}</h2>
          <div className="card card-flush">
            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th>Giờ</th>
                    <th>Khách</th>
                    <th>Địa điểm</th>
                    <th>Nhân viên</th>
                    <th>Trạng thái</th>
                    <th className="actions">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td className="num">
                        {formatTime(item.scheduledAt)}
                        <div className="muted small">{item.durationMinutes} phút</div>
                      </td>
                      <td>
                        <Link to={`/lead/${item.leadId}`}>{item.contactName}</Link>
                        {item.listing ? <div className="muted small">{item.listing.code ?? item.listing.title}</div> : null}
                      </td>
                      <td className="small">
                        {item.location}
                        {item.outcome ? <div className="muted pre">Kết quả: {item.outcome}</div> : null}
                      </td>
                      <td>{item.staff.displayName ?? '—'}</td>
                      <td>
                        <Badge tone={APPOINTMENT_STATUS_TONE[item.status]}>{APPOINTMENT_STATUS_LABEL[item.status]}</Badge>
                      </td>
                      <td className="actions">
                        {item.status === 'SCHEDULED' ? (
                          <button type="button" className="btn btn-small" onClick={() => setEditing(item)}>
                            Cập nhật
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ))}
      {data && data.totalPages > 1 ? <Pager page={data.page} totalPages={data.totalPages} totalItems={data.totalItems} onPage={(next) => update({ page: String(next) })} /> : null}
      <AppointmentOutcomeDialog
        appointment={editing}
        onClose={() => setEditing(null)}
        onDone={() => {
          setEditing(null);
          reload();
        }}
      />
    </>
  );
}
