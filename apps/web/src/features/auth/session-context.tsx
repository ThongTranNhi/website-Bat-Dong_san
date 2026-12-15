'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { type AccessToken, ApiError, apiRequest, type CurrentUser } from './api';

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

  const refresh = useCallback((): Promise<boolean> => {
    // Gộp các lần làm mới đồng thời thành một request: refresh token bị rotate sau mỗi lần dùng.
    refreshing.current ??= apiRequest<AccessToken>('/auth/refresh', { method: 'POST' })
      .then((token) => {
        accessToken.current = token.accessToken;
        return true;
      })
      .catch(() => false)
      .finally(() => {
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
    refresh().then(async (ok) => {
      if (cancelled) return;
      if (!ok) return clear();
      await loadUser().catch(() => clear());
    });
    return () => {
      cancelled = true;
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
