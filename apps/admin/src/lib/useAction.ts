import { useCallback, useState } from 'react';
import { ApiError } from './api';
import { useSession } from './session';

/** Gọi một thao tác ghi (POST / PATCH / PUT / DELETE) và giữ trạng thái đang chạy + lỗi để hiển thị. */
export function useAction() {
  const { request } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const run = useCallback(
    async <T,>(path: string, method: string, body?: unknown): Promise<T | null> => {
      setBusy(true);
      setError(null);
      try {
        return await request<T>(path, { method, body });
      } catch (caught) {
        setError(caught instanceof ApiError ? caught : new ApiError(0, null, 'Đã có lỗi xảy ra.'));
        return null;
      } finally {
        setBusy(false);
      }
    },
    [request],
  );

  const reset = useCallback(() => setError(null), []);
  return { run, busy, error, reset };
}
