import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG } from '../../../config/app-config.token.js';
import type { AppConfig } from '../../../config/env.js';
import type { ClientContext } from '../sessions/session.types.js';
import { AuthError } from '../shared/auth-error.js';
import { addMinutes, Clock } from '../shared/clock.js';
import { EmailSender } from '../shared/email-sender.js';
import { generateOpaqueToken, hashOpaqueToken } from '../shared/opaque-token.js';
import { PasswordHasher } from '../shared/password-hasher.js';
import { SecurityAuditLog } from '../shared/security-audit.js';
import { normalizeEmail } from '../users/normalize-email.js';
import { UsersRepository } from '../users/users.repository.js';
import { PasswordResetTokenRepository } from './one-time-token.repository.js';
import { findUsableToken } from './verify-one-time-token.js';

@Injectable()
export class PasswordResetService {
  constructor(
    @Inject(UsersRepository) private readonly users: UsersRepository,
    @Inject(PasswordResetTokenRepository) private readonly tokens: PasswordResetTokenRepository,
    @Inject(PasswordHasher) private readonly hasher: PasswordHasher,
    @Inject(EmailSender) private readonly email: EmailSender,
    @Inject(SecurityAuditLog) private readonly audit: SecurityAuditLog,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /**
   * Luôn kết thúc giống nhau (không tiết lộ email có tồn tại). Chỉ tài khoản ACTIVE nhận email reset;
   * tài khoản chưa xác minh dùng luồng gửi lại email xác minh.
   */
  async requestReset(email: string, client: ClientContext): Promise<void> {
    const user = await this.users.findByNormalizedEmail(normalizeEmail(email));
    // Chỉ gửi tới email đã xác minh: email liên hệ nhập lúc đăng ký bằng số điện thoại chưa được chứng minh.
    if (!user || user.status !== 'ACTIVE' || !user.emailVerifiedAt || !user.normalizedEmail) return;

    const now = this.clock.now();
    const token = generateOpaqueToken();
    await this.tokens.replaceToken({
      userId: user.id,
      tokenHash: hashOpaqueToken(token),
      expiresAt: addMinutes(now, this.config.auth.passwordResetTtlMinutes),
      now,
    });
    await this.email.send({ type: 'PASSWORD_RESET', to: user.normalizedEmail, token });
    await this.audit.record({ type: 'PASSWORD_RESET_REQUESTED', userId: user.id, ...client });
  }

  /** Đặt mật khẩu mới và thu hồi mọi session; không tự đăng nhập sau khi reset. */
  async resetPassword(token: string, newPassword: string, client: ClientContext): Promise<void> {
    const now = this.clock.now();
    const record = await findUsableToken(this.tokens, token, now);
    const passwordHash = await this.hasher.hash(newPassword);

    if (!(await this.tokens.consumeAndResetPassword(record.id, passwordHash, now))) {
      throw new AuthError('AUTH_TOKEN_INVALID');
    }
    await this.audit.record({ type: 'PASSWORD_RESET_COMPLETED', userId: record.userId, ...client });
  }
}
