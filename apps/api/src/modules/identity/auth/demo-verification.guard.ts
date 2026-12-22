import { type CanActivate, type ExecutionContext, Inject, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { APP_CONFIG } from '../../../config/app-config.token.js';
import type { AppConfig } from '../../../config/env.js';
import { AuthError } from '../shared/auth-error.js';
import type { UserAccount } from '../users/user.types.js';
import type { AuthenticatedRequest } from './auth.decorators.js';

export const DEMO_VERIFICATION_KEY = 'identity:demoVerification';

/**
 * Route chỉ dùng được khi tài khoản đã hoàn thành cả hai bước xác minh MINH HỌA (email + CCCD) — chỉ áp dụng khi
 * DEMO_MODE bật. Dùng cho tạo tin và gửi tin đi kiểm duyệt.
 */
export const RequireDemoVerification = () => SetMetadata(DEMO_VERIFICATION_KEY, true);

/** Các bước minh họa tài khoản còn thiếu (rỗng khi đã đủ). */
export function missingDemoSteps(user: UserAccount): Array<'email' | 'identity'> {
  return [
    ...(user.demoEmailVerifiedAt ? [] : (['email'] as const)),
    ...(user.demoIdentityVerifiedAt ? [] : (['identity'] as const)),
  ];
}

/**
 * Guard toàn cục, chạy sau AuthGuard / RolesGuard / PermissionsGuard: đọc trạng thái xác minh từ tài khoản vừa tải từ
 * database (không tin dữ liệu từ client), nên không thể bỏ qua bằng cách gọi API trực tiếp.
 */
@Injectable()
export class DemoVerificationGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    if (!this.config.demoMode) return true;
    const required = this.reflector.getAllAndOverride<boolean>(DEMO_VERIFICATION_KEY, [context.getHandler(), context.getClass()]);
    if (!required) return true;
    const auth = context.switchToHttp().getRequest<AuthenticatedRequest>().auth;
    if (!auth) throw new AuthError('AUTH_UNAUTHENTICATED');
    const missing = missingDemoSteps(auth.user);
    if (missing.length > 0) throw new AuthError('DEMO_VERIFICATION_REQUIRED', missing.map((step) => `missing=${step}`));
    return true;
  }
}
