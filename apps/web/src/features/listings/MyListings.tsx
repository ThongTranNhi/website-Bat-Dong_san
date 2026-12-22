'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Alert } from '../auth/components/fields';
import { formatDate, formatPrice, STATUS_LABELS } from './labels';
import { errorMessage, useListingsApi } from './listings-api';
import type { MemberListingStatus, MemberListingSummary, Page } from './types';

const FILTERS: { value: MemberListingStatus | undefined; label: string }[] = [
  { value: undefined, label: 'Tất cả' },
  { value: 'DRAFT', label: 'Bản nháp' },
  { value: 'PENDING_REVIEW', label: 'Chờ duyệt' },
  { value: 'CHANGES_REQUESTED', label: 'Cần sửa' },
  { value: 'PUBLISHED', label: 'Đang hiển thị' },
  { value: 'HIDDEN', label: 'Đang ẩn' },
  { value: 'EXPIRED', label: 'Hết hạn' },
  { value: 'REJECTED', label: 'Bị từ chối' },
  { value: 'ARCHIVED', label: 'Lưu trữ' },
];

function filterFromParam(value: string | null): MemberListingStatus | undefined {
  return FILTERS.find((item) => item.value !== undefined && item.value === value)?.value;
}

type Action = 'submit' | 'hide' | 'unhide' | 'renew' | 'archive';

const CONFIRM: Partial<Record<Action, string>> = {
  archive: 'Lưu trữ tin này? Tin sẽ rời trang công khai và không sửa được nữa.',
  hide: 'Tạm ẩn tin khỏi trang công khai? Bạn có thể hiện lại bất cứ lúc nào.',
};

const SUCCESS: Record<Action, string> = {
  submit: 'Đã gửi tin đi kiểm duyệt.',
  hide: 'Đã ẩn tin.',
  unhide: 'Tin đã hiển thị lại.',
  renew: 'Đã gia hạn tin thêm 30 ngày.',
  archive: 'Đã lưu trữ tin.',
};

/** Danh sách tin của thành viên: lọc theo trạng thái, thao tác sửa, gửi duyệt, ẩn/hiện, gia hạn, lưu trữ. */
export function MyListings() {
  const api = useListingsApi();
  const params = useSearchParams();
  // Bộ lọc khởi tạo từ URL (ví dụ menu "Tin nháp" → ?status=DRAFT); chỉ nhận giá trị có trong danh sách lọc.
  const statusParam = params.get('status');
  const [filter, setFilter] = useState<MemberListingStatus | undefined>(() => filterFromParam(statusParam));
  const [page, setPage] = useState(1);

  useEffect(() => {
    setFilter(filterFromParam(statusParam));
    setPage(1);
  }, [statusParam]);
  const [data, setData] = useState<Page<MemberListingSummary> | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [status, setStatus] = useState<{ tone: 'error' | 'success'; text: string } | null>(
    params.get('da-gui') ? { tone: 'success', text: 'Đã gửi tin đi kiểm duyệt. Doanh nghiệp sẽ xem xét trong thời gian sớm nhất.' } : null,
  );

  const load = useCallback(async () => {
    try {
      setData(await api.list(filter, page));
    } catch (caught) {
      setStatus({ tone: 'error', text: errorMessage(caught) });
    }
  }, [api, filter, page]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(listing: MemberListingSummary, action: Action) {
    const question = CONFIRM[action];
    if (question && !window.confirm(question)) return;
    setBusyId(listing.id);
    setStatus(null);
    try {
      await api.action(listing.id, action);
      setStatus({ tone: 'success', text: SUCCESS[action] });
      await load();
    } catch (caught) {
      setStatus({ tone: 'error', text: errorMessage(caught) });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-serif text-3xl text-[#0f172a] sm:text-4xl">Tin đăng của tôi</h1>
        <Link
          href="/tai-khoan/dang-tin"
          className="flex min-h-[48px] items-center rounded-lg bg-[#0d1927] px-6 text-base font-semibold text-white hover:bg-[#142232]"
        >
          + Đăng tin mới
        </Link>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Lọc theo trạng thái">
        {FILTERS.map((item) => (
          <button
            key={item.label}
            type="button"
            role="tab"
            aria-selected={filter === item.value}
            onClick={() => {
              setFilter(item.value);
              setPage(1);
            }}
            className={`min-h-[44px] whitespace-nowrap rounded-full border px-4 text-sm font-semibold ${
              filter === item.value ? 'border-[#0d1927] bg-[#0d1927] text-white' : 'border-slate-300 text-[#0f172a] hover:bg-slate-50'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {status ? <Alert tone={status.tone}>{status.text}</Alert> : null}

      {!data ? (
        <p className="py-12 text-center text-base text-slate-500" role="status">
          Đang tải…
        </p>
      ) : data.items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 px-6 py-12 text-center">
          <p className="text-base text-slate-600">{filter ? 'Không có tin nào ở trạng thái này.' : 'Bạn chưa có tin đăng nào.'}</p>
          {!filter ? (
            <Link href="/tai-khoan/dang-tin" className="mt-4 inline-block font-semibold text-[#b39264] hover:text-[#0d1927]">
              Đăng tin đầu tiên →
            </Link>
          ) : null}
        </div>
      ) : (
        <ul className="space-y-4">
          {data.items.map((listing) => (
            <ListingCard key={listing.id} listing={listing} busy={busyId === listing.id} onAction={(action) => void run(listing, action)} />
          ))}
        </ul>
      )}

      {data && data.totalPages > 1 ? (
        <nav className="flex items-center justify-center gap-3" aria-label="Phân trang">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
            className="min-h-[44px] rounded-lg border border-slate-300 px-4 disabled:opacity-40"
          >
            Trước
          </button>
          <span className="text-sm text-slate-600">
            Trang {data.page}/{data.totalPages}
          </span>
          <button
            type="button"
            disabled={page >= data.totalPages}
            onClick={() => setPage(page + 1)}
            className="min-h-[44px] rounded-lg border border-slate-300 px-4 disabled:opacity-40"
          >
            Sau
          </button>
        </nav>
      ) : null}
    </div>
  );
}

function ListingCard({
  listing,
  busy,
  onAction,
}: {
  listing: MemberListingSummary;
  busy: boolean;
  onAction: (action: Action) => void;
}) {
  const badge = STATUS_LABELS[listing.status];
  const { actions } = listing;
  return (
    <li className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm sm:flex">
      <div className="aspect-[4/3] bg-slate-100 sm:w-56 sm:shrink-0">
        {listing.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- URL ký tạm thời.
          <img src={listing.coverUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full items-center justify-center text-sm text-slate-400">Chưa có ảnh</span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded px-2 py-0.5 text-sm font-semibold ${badge.tone}`}>{badge.label}</span>
          {listing.hasPendingRevision && listing.status !== 'PENDING_REVIEW' ? (
            <span className="rounded bg-amber-50 px-2 py-0.5 text-sm text-amber-800">Có bản cập nhật chờ duyệt</span>
          ) : null}
          <span className="text-sm text-slate-500">{listing.transactionType === 'RENT' ? 'Cho thuê' : 'Bán'}</span>
        </div>
        <h2 className="text-lg font-semibold text-[#0f172a]">{listing.title ?? 'Tin chưa có tiêu đề'}</h2>
        <p className="text-base text-slate-700">
          {formatPrice(listing.priceAmount, listing.transactionType === 'RENT')}
          {listing.area ? ` · ${listing.area.toLocaleString('vi-VN')} m²` : ''}
        </p>
        <p className="text-sm text-slate-500">
          Cập nhật {formatDate(listing.updatedAt)}
          {listing.expiresAt ? ` · Hết hạn ${formatDate(listing.expiresAt)}` : ''}
        </p>
        {listing.latestFeedback && listing.latestFeedback.decision !== 'APPROVED' && listing.latestFeedback.memberFeedback ? (
          <p className="rounded-lg bg-[#faf6f0] px-3 py-2 text-sm text-[#5b4a33]">
            Phản hồi kiểm duyệt: {listing.latestFeedback.memberFeedback}
          </p>
        ) : null}
        <div className="mt-auto flex flex-wrap gap-2">
          {actions.canEdit ? (
            <Link
              href={`/tai-khoan/tin-dang/${listing.id}`}
              className="flex min-h-[40px] items-center rounded-lg bg-[#0d1927] px-4 text-sm font-semibold text-white hover:bg-[#142232]"
            >
              {listing.status === 'DRAFT' ? 'Tiếp tục soạn' : 'Sửa tin'}
            </Link>
          ) : null}
          {actions.canSubmit ? <ActionButton label="Gửi duyệt" busy={busy} onClick={() => onAction('submit')} /> : null}
          {actions.canHide ? <ActionButton label="Ẩn tin" busy={busy} onClick={() => onAction('hide')} /> : null}
          {actions.canUnhide ? <ActionButton label="Hiện lại" busy={busy} onClick={() => onAction('unhide')} /> : null}
          {actions.canRenew ? <ActionButton label="Gia hạn 30 ngày" busy={busy} onClick={() => onAction('renew')} /> : null}
          {actions.canArchive ? (
            <ActionButton label="Lưu trữ" busy={busy} onClick={() => onAction('archive')} tone="danger" />
          ) : null}
        </div>
      </div>
    </li>
  );
}

function ActionButton({
  label,
  busy,
  onClick,
  tone = 'default',
}: {
  label: string;
  busy: boolean;
  onClick: () => void;
  tone?: 'default' | 'danger';
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className={`min-h-[40px] rounded-lg border px-4 text-sm font-semibold disabled:opacity-50 ${
        tone === 'danger' ? 'border-red-200 text-red-700 hover:bg-red-50' : 'border-slate-300 text-[#0f172a] hover:bg-slate-50'
      }`}
    >
      {label}
    </button>
  );
}
