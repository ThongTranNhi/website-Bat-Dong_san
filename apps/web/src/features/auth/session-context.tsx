'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { type AccessToken, ApiError, apiRequest, type CurrentUser } from './api';
import { isTransientStatus, retryDelayMs } from './session-retry';

type Status = 'loading' | 'authenticated' | 'anonymous';

interface SessionValue {
  status: Status;
  user: CurrentUser | null;
  /** Lưu access token vừa nhận (sau đăng nhập/xác minh) và tải thông tin người dùng. */
  signIn: (token: AccessToken) => Promise<void>;
  signOut: () => Promise<void>;
  /** Gọi API cần đăng nhập; tự làm mới access token một lần khi hết hạn. */
  authorized: <T>(path: string, init?: { method?: string; body?: unknown }) => Promise<T>;
  /** Chạy request tự dựng (ví dụ tải tệp có tiến độ) với access token; làm mới một lần khi hết hạn. */
  withAccessToken: <T>(run: (token: string) => Promise<T>) => Promise<T>;
  setUser: (user: CurrentUser) => void;
}

const SessionContext = createContext<SessionValue | null>(null);

const EXPIRED_CODES = new Set(['AUTH_TOKEN_EXPIRED', 'AUTH_TOKEN_INVALID', 'AUTH_UNAUTHENTICATED']);
/** Số lần thử lại /auth/refresh khi gặp lỗi tạm thời (429, mất mạng, 5xx). */
const MAX_REFRESH_RETRIES = 2;
/** Khi mở trang mà vẫn lỗi tạm thời: thử khôi phục phiên lại sau khoảng này. */
const BOOT_RETRY_MS = 5_000;

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<CurrentUser | null>(null);
  // Access token chỉ trong bộ nhớ: tải lại trang thì lấy token mới bằng cookie refresh (HttpOnly).
  const accessToken = useRef<string | null>(null);
  const refreshing = useRef<Promise<boolean> | null>(null);

  const clear = useCallback(() => {
    accessToken.current = null;
    setUser(null);
    setStatus('anonymous');
  }, []);

  /**
   * Làm mới access token. `false` = phiên chắc chắn không còn (401…). Lỗi tạm thời (429, mất mạng, 5xx) được thử lại
   * vài lần; nếu vẫn lỗi thì ném ApiError đó — người gọi KHÔNG đăng xuất người dùng vì cookie refresh có thể còn hạn.
   */
  const refresh = useCallback((): Promise<boolean> => {
    // Gộp các lần làm mới đồng thời thành một request: refresh token bị rotate sau mỗi lần dùng.
    refreshing.current ??= (async () => {
      for (let attempt = 0; ; attempt++) {
        try {
          const token = await apiRequest<AccessToken>('/auth/refresh', { method: 'POST' });
          accessToken.current = token.accessToken;
          return true;
        } catch (error) {
          if (!(error instanceof ApiError) || !isTransientStatus(error.status)) return false;
          if (attempt >= MAX_REFRESH_RETRIES) throw error;
          await new Promise((resolve) => setTimeout(resolve, retryDelayMs(attempt, error.retryAfterSeconds)));
        }
      }
    })().finally(() => {
      refreshing.current = null;
    });
    return refreshing.current;
  }, []);

  const authorized = useCallback(
    async <T,>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> => {
      if (!accessToken.current && !(await refresh())) {
        clear();
        throw new ApiError(401, 'AUTH_UNAUTHENTICATED', 'Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.');
      }
      try {
        return await apiRequest<T>(path, { ...init, accessToken: accessToken.current });
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 401 || !EXPIRED_CODES.has(error.code ?? '')) throw error;
        if (!(await refresh())) {
          clear();
          throw error;
        }
        return apiRequest<T>(path, { ...init, accessToken: accessToken.current });
      }
    },
    [clear, refresh],
  );

  const withAccessToken = useCallback(
    async <T,>(run: (token: string) => Promise<T>): Promise<T> => {
      if (!accessToken.current && !(await refresh())) {
        clear();
        throw new ApiError(401, 'AUTH_UNAUTHENTICATED', 'Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.');
      }
      try {
        return await run(accessToken.current as string);
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 401 || !EXPIRED_CODES.has(error.code ?? '')) throw error;
        if (!(await refresh())) {
          clear();
          throw error;
        }
        return run(accessToken.current as string);
      }
    },
    [clear, refresh],
  );

  const loadUser = useCallback(async () => {
    const me = await authorized<CurrentUser>('/auth/me');
    setUser(me);
    setStatus('authenticated');
  }, [authorized]);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Khôi phục phiên khi mở trang. Lỗi tạm thời: giữ trạng thái "đang tải" và thử lại sau, không đăng xuất.
    const restore = async () => {
      try {
        const ok = await refresh();
        if (cancelled) return;
        if (!ok) return clear();
        await loadUser();
      } catch (error) {
        if (cancelled) return;
        if (error instanceof ApiError && isTransientStatus(error.status)) {
          timer = setTimeout(() => void restore(), BOOT_RETRY_MS);
          return;
        }
        clear();
      }
    };
    void restore();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [clear, loadUser, refresh]);

  const signIn = useCallback(
    async (token: AccessToken) => {
      accessToken.current = token.accessToken;
      await loadUser();
    },
    [loadUser],
  );

  const signOut = useCallback(async () => {
    await apiRequest<void>('/auth/logout', { method: 'POST' }).catch(() => undefined);
    clear();
  }, [clear]);

  const value = useMemo<SessionValue>(
    () => ({ status, user, signIn, signOut, authorized, withAccessToken, setUser }),
    [status, user, signIn, signOut, authorized, withAccessToken],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession phải nằm trong <SessionProvider>');
  return value;
}
