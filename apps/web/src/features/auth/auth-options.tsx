'use client';

import { useEffect, useState } from 'react';
import { type AuthOptions, apiRequest, FALLBACK_AUTH_OPTIONS } from './api';

let cached: Promise<AuthOptions> | null = null;

function loadAuthOptions(): Promise<AuthOptions> {
  cached ??= apiRequest<AuthOptions>('/auth/options').catch(() => {
    // Lỗi mạng: lần sau thử lại; tạm dùng mặc định an toàn (ẩn đăng nhập bằng mã).
    cached = null;
    return FALLBACK_AUTH_OPTIONS;
  });
  return cached;
}

/** Cấu hình xác thực do API quyết định lúc chạy (không cần build lại web khi bật / tắt DEMO_MODE). */
export function useAuthOptions(): AuthOptions | null {
  const [options, setOptions] = useState<AuthOptions | null>(null);
  useEffect(() => {
    let active = true;
    loadAuthOptions().then((value) => {
      if (active) setOptions(value);
    });
    return () => {
      active = false;
    };
  }, []);
  return options;
}
