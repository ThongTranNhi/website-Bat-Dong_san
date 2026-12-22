import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, isTransient, rawRequest } from './api';
import type { CurrentUser, RoleCode } from './types';

/** Role được vào Admin Dashboard. API vẫn kiểm tra permission từng thao tác. */
export const STAFF_ROLES: RoleCode[] = ['EMPLOYEE', 'TEAM_LEAD', 'ADMIN', 'SUPER_ADMIN'];

interface AccessToken {
  accessToken: string;
  expiresIn: number;
}

type SessionState =
  | { kind: 'loading' }
  | { kind: 'anonymous' }
  | { kind: 'signed-in'; user: CurrentUser }
  /** Đăng nhập được nhưng không phải nhân viên. */
  | { kind: 'forbidden'; user: CurrentUser };

interface SessionValue {
  state: SessionState;
  login(identifier: string, password: string): Promise<void>;
  logout(): Promise<void>;
  /** Gọi API có access token; tự làm mới token một lần khi gặp 401. */
  request<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T>;
}

const SessionContext = createContext<SessionValue | null>(null);
const BOOT_RETRY_MS = 5_000;

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ kind: 'loading' });
  const token = useRef<string | null>(null);
  const refreshing = useRef<Promise<boolean> | null>(null);

  const applyUser = useCallback((user: CurrentUser) => {
    setState(STAFF_ROLES.includes(user.role) ? { kind: 'signed-in', user } : { kind: 'forbidden', user });
  }, []);

  /** true: có token mới; false: phiên hết hạn thật. Lỗi tạm thời (429, mạng, 5xx) được ném ra, không đăng xuất. */
  const refresh = useCallback((): Promise<boolean> => {
    refreshing.current ??= rawRequest<AccessToken>('/auth/refresh', { method: 'POST' })
      .then((result) => {
        token.current = result.accessToken;
        return true;
      })
      .catch((error: unknown) => {
        if (isTransient(error)) throw error;
        token.current = null;
        return false;
      })
      .finally(() => {
        refreshing.current = null;
      });
    return refreshing.current;
  }, []);

  const request = useCallback(
    async <T,>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> => {
      try {
        return await rawRequest<T>(path, { ...init, accessToken: token.current });
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 401) throw error;
        if (!(await refresh())) {
          setState({ kind: 'anonymous' });
          throw error;
        }
        return rawRequest<T>(path, { ...init, accessToken: token.current });
      }
    },
    [refresh],
  );

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const restore = async () => {
      try {
        if (!(await refresh())) {
          if (!cancelled) setState({ kind: 'anonymous' });
          return;
        }
        const user = await rawRequest<CurrentUser>('/auth/me', { accessToken: token.current });
        if (!cancelled) applyUser(user);
      } catch (error) {
        if (cancelled) return;
        if (isTransient(error)) timer = setTimeout(restore, BOOT_RETRY_MS);
        else setState({ kind: 'anonymous' });
      }
    };
    void restore();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [refresh, applyUser]);

  const login = useCallback(
    async (identifier: string, password: string) => {
      const result = await rawRequest<AccessToken>('/auth/login', { method: 'POST', body: { identifier, password, rememberMe: false } });
      token.current = result.accessToken;
      applyUser(await rawRequest<CurrentUser>('/auth/me', { accessToken: token.current }));
    },
    [applyUser],
  );

  const logout = useCallback(async () => {
    try {
      await rawRequest<void>('/auth/logout', { method: 'POST' });
    } finally {
      token.current = null;
      setState({ kind: 'anonymous' });
    }
  }, []);

  const value = useMemo(() => ({ state, login, logout, request }), [state, login, logout, request]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside SessionProvider');
  return value;
}

/** Người dùng hiện tại (chỉ gọi trong vùng đã đăng nhập). */
export function useCurrentUser(): CurrentUser {
  const { state } = useSession();
  if (state.kind !== 'signed-in') throw new Error('Not signed in');
  return state.user;
}

/** Role ADMIN / SUPER_ADMIN: được duyệt tin, quản lý tài khoản (theo permission đã seed). */
export function isAdmin(user: CurrentUser): boolean {
  return user.role === 'ADMIN' || user.role === 'SUPER_ADMIN';
}
