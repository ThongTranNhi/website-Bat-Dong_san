'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../auth/api';
import { Alert } from '../auth/components/fields';
import { useSession } from '../auth/session-context';
import { Panel } from './AccountShell';

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

interface NotificationPage {
  items: NotificationItem[];
  page: number;
  totalPages: number;
  totalItems: number;
  unread: number;
}

const timeFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });

/** Chỉ mở liên kết nội bộ (API đã chặn liên kết ngoài; kiểm tra thêm ở đây). */
const isInternal = (link: string | null): link is string => !!link && link.startsWith('/') && !link.startsWith('//');

export function NotificationsCenter() {
  const { authorized } = useSession();
  const [page, setPage] = useState(1);
  const [data, setData] = useState<NotificationPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await authorized<NotificationPage>(`/me/notifications?page=${page}&pageSize=20`));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Không tải được thông báo.');
    }
  }, [authorized, page]);

  useEffect(() => {
    void load();
  }, [load]);

  async function markRead(id?: string) {
    setBusy(true);
    try {
      await authorized('/me/notifications/read', { method: 'POST', body: id ? { id } : {} });
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Không cập nhật được thông báo.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title="Thông báo" description="Kết quả kiểm duyệt tin đăng và thông báo từ Asteria Property.">
      {error ? <Alert>{error}</Alert> : null}
      {data && data.unread > 0 ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-base text-slate-700">{data.unread} thông báo chưa đọc</p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void markRead()}
            className="min-h-[44px] rounded-lg border border-slate-300 px-4 text-base font-medium text-[#0f172a] hover:bg-slate-50 disabled:opacity-60"
          >
            Đánh dấu tất cả đã đọc
          </button>
        </div>
      ) : null}
      {!data && !error ? (
        <p className="text-base text-slate-500" role="status">
          Đang tải…
        </p>
      ) : null}
      {data && data.items.length === 0 ? <p className="text-base text-slate-600">Bạn chưa có thông báo nào.</p> : null}
      {data && data.items.length > 0 ? (
        <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200">
          {data.items.map((item) => (
            <li key={item.id} className={`p-4 ${item.readAt ? '' : 'bg-[#faf6f0]'}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="text-base font-semibold text-[#0f172a]">
                  {item.readAt ? null : <span className="mr-2 inline-block h-2 w-2 rounded-full bg-[#b39264]" aria-label="Chưa đọc" />}
                  {item.title}
                </p>
                <time className="text-sm text-slate-500" dateTime={item.createdAt}>
                  {timeFormat.format(new Date(item.createdAt))}
                </time>
              </div>
              {item.body ? <p className="mt-1 whitespace-pre-wrap text-base text-slate-700">{item.body}</p> : null}
              <div className="mt-2 flex flex-wrap gap-4 text-sm">
                {isInternal(item.link) ? (
                  item.link.startsWith('/tai-khoan') ? (
                    <Link href={item.link} className="font-medium text-[#8a6d43] underline" onClick={() => void markRead(item.id)}>
                      Xem chi tiết
                    </Link>
                  ) : (
                    <a href={item.link} className="font-medium text-[#8a6d43] underline" onClick={() => void markRead(item.id)}>
                      Xem chi tiết
                    </a>
                  )
                ) : null}
                {item.readAt ? null : (
                  <button type="button" className="text-slate-600 underline" disabled={busy} onClick={() => void markRead(item.id)}>
                    Đánh dấu đã đọc
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {data && data.totalPages > 1 ? (
        <div className="mt-4 flex items-center justify-between text-base">
          <button type="button" className="underline disabled:opacity-50" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            ‹ Trước
          </button>
          <span className="text-slate-600">
            Trang {data.page}/{data.totalPages}
          </span>
          <button type="button" className="underline disabled:opacity-50" disabled={page >= data.totalPages} onClick={() => setPage(page + 1)}>
            Sau ›
          </button>
        </div>
      ) : null}
    </Panel>
  );
}
