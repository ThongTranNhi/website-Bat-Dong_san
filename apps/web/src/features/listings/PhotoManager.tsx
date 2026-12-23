'use client';

import { useRef, useState } from 'react';
import { errorMessage, type ListingsApi } from './listings-api';
import { prepareImageForUpload } from './prepare-upload';
import type { MediaView } from './types';

export const MIN_PHOTOS = 3;
export const MAX_PHOTOS = 20;
const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];

interface UploadItem {
  key: string;
  name: string;
  progress: number;
  error: string | null;
}

/**
 * Ảnh của tin: tải lên (JPG/PNG/WebP ≤ 10 MB), sắp thứ tự, chọn ảnh bìa (ảnh đầu tiên), bỏ khỏi tin,
 * xóa hẳn. Ảnh chỉ công khai sau khi tin được duyệt; server bỏ metadata/GPS của ảnh.
 */
export function PhotoManager({
  api,
  listingId,
  pool,
  selected,
  onPoolChange,
  onSelectedChange,
  error,
}: {
  api: ListingsApi;
  listingId: string;
  pool: MediaView[];
  selected: string[];
  onPoolChange: (pool: MediaView[]) => void;
  onSelectedChange: (ids: string[]) => void;
  error?: string | null;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // Giá trị mới nhất trong lúc tải tuần tự nhiều ảnh.
  const latest = useRef({ pool, selected });
  latest.current = { pool, selected };

  const byId = new Map(pool.map((media) => [media.id, media]));
  const unused = pool.filter((media) => !selected.includes(media.id));

  function patchUpload(key: string, change: Partial<UploadItem>) {
    setUploads((items) => items.map((item) => (item.key === key ? { ...item, ...change } : item)));
  }

  async function addFiles(files: FileList | File[]) {
    const list = Array.from(files);
    if (list.length === 0) return;
    setNotice(null);
    const items = list.map((file, index) => ({
      key: `${Date.now()}-${index}-${file.name}`,
      name: file.name,
      progress: 0,
      error: !ACCEPTED.includes(file.type) ? 'Chỉ nhận ảnh JPG, PNG hoặc WebP.' : null,
    }));
    setUploads((current) => [...current.filter((item) => item.error || item.progress < 100), ...items]);
    setBusy(true);
    for (let index = 0; index < list.length; index += 1) {
      const file = list[index];
      const item = items[index];
      if (item.error) continue;
      try {
        // Ảnh lớn được thu nhỏ trên máy người dùng trước (xem prepare-upload.ts); giới hạn 10 MB áp cho ảnh sẽ gửi đi.
        const prepared = await prepareImageForUpload(file);
        if (prepared.size > MAX_BYTES) {
          patchUpload(item.key, { error: 'Ảnh vượt quá 10 MB.' });
          continue;
        }
        const media = await api.upload(listingId, prepared, (progress) => patchUpload(item.key, { progress }));
        patchUpload(item.key, { progress: 100 });
        const { pool: currentPool, selected: currentSelected } = latest.current;
        if (!currentPool.some((existing) => existing.id === media.id)) {
          latest.current.pool = [...currentPool, media];
          onPoolChange(latest.current.pool);
        }
        if (!currentSelected.includes(media.id)) {
          if (currentSelected.length < MAX_PHOTOS) {
            latest.current.selected = [...currentSelected, media.id];
            onSelectedChange(latest.current.selected);
          } else {
            setNotice(`Tin đã đủ ${MAX_PHOTOS} ảnh; ảnh mới được giữ trong mục "Ảnh chưa dùng".`);
          }
        } else {
          setNotice('Ảnh này đã có trong tin.');
        }
      } catch (caught) {
        patchUpload(item.key, { error: errorMessage(caught) });
      }
    }
    setBusy(false);
    // Ẩn các dòng đã tải xong sau một lúc, giữ lại dòng lỗi.
    setTimeout(() => setUploads((current) => current.filter((item) => item.error)), 1500);
  }

  function move(index: number, delta: number) {
    const next = [...selected];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    onSelectedChange(next);
  }

  function makeCover(index: number) {
    const next = [...selected];
    const [item] = next.splice(index, 1);
    onSelectedChange([item, ...next]);
  }

  async function destroy(mediaId: string) {
    if (!window.confirm('Xóa hẳn ảnh này khỏi kho ảnh của tin?')) return;
    setNotice(null);
    try {
      await api.removeMedia(listingId, mediaId);
      onPoolChange(pool.filter((media) => media.id !== mediaId));
      onSelectedChange(selected.filter((id) => id !== mediaId));
    } catch (caught) {
      setNotice(errorMessage(caught));
    }
  }

  return (
    <div className="space-y-6">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          void addFiles(event.dataTransfer.files);
        }}
        className={`flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-10 text-center ${
          dragging ? 'border-[#b39264] bg-[#faf6f0]' : error ? 'border-red-400' : 'border-slate-300'
        }`}
      >
        <p className="text-base font-semibold text-[#0f172a]">Kéo thả ảnh vào đây</p>
        <p className="text-sm text-slate-500">
          JPG, PNG hoặc WebP, tối đa 10 MB/ảnh, tối thiểu 600 × 400 px. Cần {MIN_PHOTOS}–{MAX_PHOTOS} ảnh.
        </p>
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={busy}
          className="min-h-[48px] rounded-lg bg-[#0d1927] px-6 text-base font-semibold text-white hover:bg-[#142232] disabled:opacity-60"
        >
          {busy ? 'Đang tải ảnh…' : 'Chọn ảnh từ máy'}
        </button>
        <input
          ref={input}
          type="file"
          accept={ACCEPTED.join(',')}
          multiple
          className="sr-only"
          tabIndex={-1}
          onChange={(event) => {
            if (event.target.files) void addFiles(event.target.files);
            event.target.value = '';
          }}
        />
      </div>

      {uploads.length > 0 ? (
        <ul className="space-y-2" aria-label="Tiến độ tải ảnh">
          {uploads.map((item) => (
            <li key={item.key} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">
              <div className="flex justify-between gap-4">
                <span className="truncate">{item.name}</span>
                <span className={item.error ? 'text-red-700' : 'text-slate-500'}>
                  {item.error ?? (item.progress >= 100 ? 'Đã xử lý' : `${item.progress}%`)}
                </span>
              </div>
              {!item.error ? (
                <div className="mt-1 h-1.5 rounded bg-slate-100" aria-hidden="true">
                  <div className="h-1.5 rounded bg-[#b39264] transition-all" style={{ width: `${item.progress}%` }} />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {notice ? (
        <p className="text-sm text-slate-700" role="status">
          {notice}
        </p>
      ) : null}

      <div>
        <h3 className="text-base font-semibold text-[#0f172a]">
          Ảnh của tin ({selected.length}/{MAX_PHOTOS})
          {selected.length < MIN_PHOTOS ? (
            <span className="ml-2 text-sm font-normal text-red-700">cần thêm {MIN_PHOTOS - selected.length} ảnh</span>
          ) : null}
        </h3>
        {error ? (
          <p className="mt-1 text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}
        {selected.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">Chưa có ảnh nào. Ảnh đầu tiên sẽ là ảnh bìa.</p>
        ) : (
          <ol className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
            {selected.map((id, index) => {
              const media = byId.get(id);
              return (
                <li key={id} className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                  <div className="relative aspect-[4/3] bg-slate-100">
                    {media?.thumbUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- URL ký tạm thời, không tối ưu qua next/image.
                      <img src={media.thumbUrl} alt={`Ảnh ${index + 1}`} className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full items-center justify-center text-sm text-slate-400">Không tải được ảnh</span>
                    )}
                    {index === 0 ? (
                      <span className="absolute left-2 top-2 rounded bg-[#0d1927] px-2 py-0.5 text-xs font-semibold text-[#c5a880]">
                        Ảnh bìa
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-1 p-2">
                    <IconButton label={`Đưa ảnh ${index + 1} lên trước`} onClick={() => move(index, -1)} disabled={index === 0}>
                      ←
                    </IconButton>
                    <IconButton
                      label={`Đưa ảnh ${index + 1} ra sau`}
                      onClick={() => move(index, 1)}
                      disabled={index === selected.length - 1}
                    >
                      →
                    </IconButton>
                    {index > 0 ? (
                      <IconButton label={`Đặt ảnh ${index + 1} làm ảnh bìa`} onClick={() => makeCover(index)}>
                        Bìa
                      </IconButton>
                    ) : null}
                    <IconButton
                      label={`Bỏ ảnh ${index + 1} khỏi tin`}
                      onClick={() => onSelectedChange(selected.filter((other) => other !== id))}
                    >
                      Bỏ
                    </IconButton>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {unused.length > 0 ? (
        <div>
          <h3 className="text-base font-semibold text-[#0f172a]">Ảnh chưa dùng</h3>
          <ul className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-4 xl:grid-cols-6">
            {unused.map((media) => (
              <li key={media.id} className="overflow-hidden rounded-lg border border-slate-200">
                <div className="aspect-[4/3] bg-slate-100">
                  {media.thumbUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- URL ký tạm thời.
                    <img src={media.thumbUrl} alt="Ảnh chưa dùng" className="h-full w-full object-cover" />
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-1 p-2">
                  <IconButton
                    label="Thêm ảnh vào tin"
                    onClick={() => onSelectedChange([...selected, media.id])}
                    disabled={selected.length >= MAX_PHOTOS}
                  >
                    Thêm
                  </IconButton>
                  <IconButton label="Xóa hẳn ảnh" onClick={() => void destroy(media.id)}>
                    Xóa
                  </IconButton>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function IconButton({
  label,
  children,
  ...button
}: { label: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="min-h-[36px] min-w-[36px] rounded border border-slate-200 px-2 text-sm text-[#0f172a] hover:bg-slate-50 disabled:opacity-40"
      {...button}
    >
      {children}
    </button>
  );
}
