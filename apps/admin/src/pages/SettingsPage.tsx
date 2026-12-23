import { useState } from 'react';
import { ErrorBox, Loading, PageHeader } from '../components/ui';
import { formatDateTime } from '../lib/format';
import type { Setting } from '../lib/types';
import { useAction } from '../lib/useAction';
import { useApi } from '../lib/useApi';

export function SettingsPage() {
  const { data, error, loading, reload } = useApi<{ items: Setting[] }>('/admin/settings');
  const [notice, setNotice] = useState<string | null>(null);
  const groups = new Map<string, Setting[]>();
  for (const item of data?.items ?? []) groups.set(item.group, [...(groups.get(item.group) ?? []), item]);

  return (
    <>
      <PageHeader title="Cài đặt" description="Thông tin doanh nghiệp hiển thị trên website và tham số vận hành CRM. Mọi thay đổi được ghi nhật ký kiểm toán." />
      <div className="alert alert-info">
        Cấu hình kỹ thuật (DEMO_MODE, khóa API, kết nối dữ liệu) nằm trong biến môi trường của máy chủ, không chỉnh ở đây.
      </div>
      {notice ? (
        <div className="alert alert-success" role="status">
          {notice}
        </div>
      ) : null}
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : null}
      {[...groups].map(([group, items]) => (
        <section key={group} className="card card-flush" style={{ marginBottom: 16 }}>
          <h2 className="card-title" style={{ padding: '16px 16px 0' }}>
            {group}
          </h2>
          {items.map((item) => (
            <SettingRow
              key={item.key}
              setting={item}
              onSaved={(message) => {
                setNotice(message);
                reload();
              }}
            />
          ))}
        </section>
      ))}
    </>
  );
}

function SettingRow({ setting, onSaved }: { setting: Setting; onSaved(message: string): void }) {
  const numeric = typeof setting.defaultValue === 'number';
  const [draft, setDraft] = useState(setting.value === null || setting.value === undefined ? '' : String(setting.value));
  const { run, busy, error } = useAction();
  const original = setting.value === null || setting.value === undefined ? '' : String(setting.value);

  async function save() {
    const value = numeric ? Number(draft) : draft.trim() === '' ? null : draft.trim();
    if (await run(`/admin/settings/${encodeURIComponent(setting.key)}`, 'PUT', { value })) onSaved(`Đã lưu “${setting.label}”.`);
  }

  async function resetToDefault() {
    if (await run(`/admin/settings/${encodeURIComponent(setting.key)}`, 'DELETE')) onSaved(`Đã khôi phục mặc định cho “${setting.label}”.`);
  }

  const inputId = `setting-${setting.key.replace(/\W/g, '-')}`;
  return (
    <div className="setting-row">
      <div>
        <label htmlFor={inputId} className="cell-title">
          {setting.label}
        </label>
        <div className="muted small">
          {setting.public ? 'Hiển thị công khai trên website · ' : 'Chỉ dùng nội bộ · '}
          {setting.isDefault ? 'đang dùng mặc định' : `sửa bởi ${setting.updatedBy?.displayName ?? '—'} lúc ${formatDateTime(setting.updatedAt)}`}
        </div>
      </div>
      <div>
        <input
          id={inputId}
          type={numeric ? 'number' : 'text'}
          value={draft}
          placeholder={setting.defaultValue === null ? 'Chưa đặt' : `Mặc định: ${String(setting.defaultValue)}`}
          onChange={(event) => setDraft(event.target.value)}
          style={{ width: '100%' }}
        />
        <ErrorBox error={error} />
      </div>
      <div className="row">
        <button type="button" className="btn btn-primary btn-small" disabled={busy || draft === original} onClick={() => void save()}>
          Lưu
        </button>
        {!setting.isDefault ? (
          <button type="button" className="btn btn-small" disabled={busy} onClick={() => void resetToDefault()}>
            Mặc định
          </button>
        ) : null}
      </div>
    </div>
  );
}
