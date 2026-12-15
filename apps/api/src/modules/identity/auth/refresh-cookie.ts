import { type CookieSerializeOptions, Inject, Injectable } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { API_PREFIX } from '../../../common/http/configure-app.js';
import { APP_CONFIG } from '../../../config/app-config.token.js';
import type { AppConfig } from '../../../config/env.js';

/** Cookie chỉ được gửi tới các endpoint auth (refresh, logout), không đi kèm mọi request API. */
export const REFRESH_COOKIE_PATH = `/${API_PREFIX}/v1/auth`;

const SECONDS_PER_DAY = 86_400;

/**
 * Đặt và xóa refresh token cookie: HttpOnly, SameSite=Lax, Secure ở production, path giới hạn.
 * Refresh token không bao giờ nằm trong JSON response hay localStorage.
 */
@Injectable()
export class RefreshCookie {
  constructor(
    @Inject(HttpAdapterHost) private readonly adapterHost: HttpAdapterHost,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  get name(): string {
    return this.config.auth.cookieName;
  }

  read(cookies: Record<string, string> | undefined): string | undefined {
    const value = cookies?.[this.name];
    return value ? value : undefined;
  }

  /** `persistent = false`: cookie phiên (không Max-Age), mất khi đóng trình duyệt. */
  set(response: unknown, refreshToken: string, persistent = true): void {
    this.adapterHost.httpAdapter.setCookie?.(response, this.name, refreshToken, {
      ...this.baseOptions(),
      // Đơn vị giây (không phải mili-giây như res.cookie của Express).
      ...(persistent ? { maxAge: this.config.auth.refreshTokenTtlDays * SECONDS_PER_DAY } : {}),
    });
  }

  clear(response: unknown): void {
    this.adapterHost.httpAdapter.clearCookie?.(response, this.name, this.baseOptions());
  }

  private baseOptions(): CookieSerializeOptions {
    return {
      httpOnly: true,
      secure: this.config.nodeEnv === 'production',
      sameSite: 'lax',
      path: REFRESH_COOKIE_PATH,
    };
  }
}
