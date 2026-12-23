import { type FormEvent, useState } from 'react';
import { Field } from '../components/Modal';
import { Empty, ErrorBox, Loading, PageHeader, Pager } from '../components/ui';
import { query } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { AdminUser, Page, SentNotification } from '../lib/types';
import { useAction } from '../lib/useAction';
import { useApi } from '../lib/useApi';
import { useFilters } from '../lib/useFilters';

type Audience = 'ALL_MEMBERS' | 'ALL_STAFF' | 'USERS';
const EMPTY = { title: '', body: '', link: '' };

export function NotificationsPage() {
  const { page, update } = useFilters([] as const);
  const sent = useApi<Page<SentNotification>>(`/admin/notifications${query({ page, pageSize: 20 })}`);
  const send = useAction();
  const [audience, setAudience] = useState<Audience>('ALL_MEMBERS');
  const [recipients, setRecipients] = useState<AdminUser[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [notice, setNotice] = useState<string | null>(null);
  const set = (key: keyof typeof EMPTY) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    const body = {
      audience,
      title: form.title,
      ...(form.body.trim() ? { body: form.body } : {}),
      ...(form.link.trim() ? { link: form.link.trim() } : {}),
      ...(audience === 'USERS' ? { userIds: recipients.map((user) => user.id) } : {}),
    };
    const result = await send.run<{ sent: number }>('/admin/notifications', 'POST', body);
    if (result) {
      setNotice(`Đã gửi tới ${result.sent} tài khoản.`);
      setForm(EMPTY);
      setRecipients([]);
      sent.reload();
    }
  }

  return (
    <>
      <PageHeader title="Thông báo" description="Thông báo trong ứng dụng (chuông thông báo ở trang tài khoản). Không gửi email hay SMS." />
      {notice ? (
        <div className="alert alert-success" role="status">
          {notice}
        </div>
      ) : null}
      <div className="grid-2">
        <form className="card" onSubmit={(event) => void submit(event)}>
          <h2 className="card-title">Gửi thông báo</h2>
          <Field label="Người nhận">
            <select value={audience} onChange={(event) => setAudience(event.target.value as Audience)}>
              <option value="ALL_MEMBERS">Mọi thành viên đang hoạt động</option>
              <option value="ALL_STAFF">Mọi nhân viên</option>
              <option value="USERS">Chọn tài khoản cụ thể</option>
            </select>
          </Field>
          {audience === 'USERS' ? <RecipientPicker value={recipients} onChange={setRecipients} /> : null}
          <Field label="Tiêu đề *">
            <input required minLength={3} maxLength={150} value={form.title} onChange={set('title')} />
          </Field>
          <Field label="Nội dung">
            <textarea maxLength={1000} value={form.body} onChange={set('body')} />
          </Field>
          <Field label="Liên kết trong website" hint="Đường dẫn nội bộ, bắt đầu bằng / (ví dụ /tai-khoan/tin-dang). Không nhận liên kết ra ngoài.">
            <input maxLength={300} pattern="/[^/\s].*|/" value={form.link} onChange={set('link')} />
          </Field>
          <ErrorBox error={send.error} />
          <button type="submit" className="btn btn-primary" disabled={send.busy || (audience === 'USERS' && recipients.length === 0)}>
            {send.busy ? 'Đang gửi…' : 'Gửi thông báo'}
          </button>
        </form>
        <section className="card card-flush">
          <h2 className="card-title" style={{ padding: '16px 16px 0' }}>
            Đã gửi gần đây
          </h2>
          <ErrorBox error={sent.error} onRetry={sent.reload} />
          {sent.loading && !sent.data ? <Loading /> : null}
          {sent.data && sent.data.items.length === 0 ? <Empty>Chưa gửi thông báo nào.</Empty> : null}
          {sent.data && sent.data.items.length > 0 ? (
            <>
              <div className="table-scroll">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Thông báo</th>
                      <th>Người nhận</th>
                      <th>Gửi lúc</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sent.data.items.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <div className="cell-title">{item.title}</div>
                          {item.body ? <div className="small muted pre">{item.body}</div> : null}
                        </td>
                        <td>
                          {item.recipient.displayName ?? '—'}
                          <div className="small muted">{item.readAt ? `Đã đọc ${formatDateTime(item.readAt)}` : 'Chưa đọc'}</div>
                        </td>
                        <td className="small">{formatDateTime(item.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pager page={sent.data.page} totalPages={sent.data.totalPages} totalItems={sent.data.totalItems} onPage={(next) => update({ page: String(next) })} />
            </>
          ) : null}
        </section>
      </div>
    </>
  );
}

function RecipientPicker({ value, onChange }: { value: AdminUser[]; onChange(users: AdminUser[]): void }) {
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const result = useApi<Page<AdminUser>>(q ? `/admin/users${query({ q, status: 'ACTIVE', pageSize: 8 })}` : null);
  return (
    <div className="field">
      <span>Tài khoản nhận ({value.length})</span>
      <div className="row">
        <input
          type="search"
          placeholder="Tìm tên, email, SĐT"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              setQ(search.trim());
            }
          }}
          aria-label="Tìm tài khoản nhận"
        />
        <button type="button" className="btn btn-small" onClick={() => setQ(search.trim())}>
          Tìm
        </button>
      </div>
      {result.data?.items.length ? (
        <ul className="mini-list">
          {result.data.items.map((user) => (
            <li key={user.id} className="row" style={{ justifyContent: 'space-between' }}>
              <span>
                {user.displayName} <span className="muted small">{user.email ?? user.phone}</span>
              </span>
              <button type="button" className="btn btn-small" disabled={value.some((item) => item.id === user.id)} onClick={() => onChange([...value, user])}>
                Thêm
              </button>
            </li>
          ))}
        </ul>
      ) : q && !result.loading ? (
        <small className="muted">Không tìm thấy tài khoản đang hoạt động.</small>
      ) : null}
      {value.length > 0 ? (
        <div className="row">
          {value.map((user) => (
            <button key={user.id} type="button" className="btn btn-small" onClick={() => onChange(value.filter((item) => item.id !== user.id))} aria-label={`Bỏ ${user.displayName}`}>
              {user.displayName} ✕
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
