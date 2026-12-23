import { useSearchParams } from 'react-router-dom';

/** Bộ lọc lưu trên URL (giữ khi tải lại / chia sẻ link). Đổi bộ lọc thì về trang 1. */
export function useFilters<K extends string>(keys: readonly K[]) {
  const [params, setParams] = useSearchParams();
  const values = Object.fromEntries(keys.map((key) => [key, params.get(key) ?? ''])) as Record<K, string>;
  const page = Number(params.get('page')) || 1;
  const update = (changes: Partial<Record<K | 'page', string>>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes) as [string, string][]) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (!('page' in changes)) next.delete('page');
    setParams(next);
  };
  return { values, page, update };
}
