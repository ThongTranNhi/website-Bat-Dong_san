import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG } from '../../../config/app-config.token.js';
import type { AppConfig } from '../../../config/env.js';
import { AuthError } from '../shared/auth-error.js';
import { addMinutes, Clock } from '../shared/clock.js';
import { EmailSender } from '../shared/email-sender.js';
import { generateOpaqueToken, hashOpaqueToken } from '../shared/opaque-token.js';
import { SecurityAuditLog } from '../shared/security-audit.js';
import { normalizeEmail } from '../users/normalize-email.js';
import { UsersRepository } from '../users/users.repository.js';
import { EmailVerificationTokenRepository } from './one-time-token.repository.js';
import { findUsableToken } from './verify-one-time-token.js';

@Injectable()
export class EmailVerificationService {
  constructor(
    @Inject(UsersRepository) private readonly users: UsersRepository,
    @Inject(EmailVerificationTokenRepository) private readonly tokens: EmailVerificationTokenRepository,
    @Inject(EmailSender) private readonly email: EmailSender,
    @Inject(SecurityAuditLog) private readonly audit: SecurityAuditLog,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async verify(token: string): Promise<void> {
    const now = this.clock.now();
    const record = await findUsableToken(this.tokens, token, now);
    if (!(await this.tokens.consumeAndVerifyUser(record.id, now))) throw new AuthError('AUTH_TOKEN_INVALID');
    await this.audit.record({ type: 'EMAIL_VERIFIED', userId: record.userId });
  }

  /** Luôn kết thúc giống nhau; chỉ gửi email khi tài khoản tồn tại và chưa xác minh. */
  async resend(email: string): Promise<void> {
    const user = await this.users.findByNormalizedEmail(normalizeEmail(email));
    // Tài khoản đăng ký bằng số điện thoại được kích hoạt bằng OTP, không bằng email.
    if (!user || user.status !== 'PENDING_VERIFICATION' || user.normalizedPhone || !user.normalizedEmail) return;

    const now = this.clock.now();
    const token = generateOpaqueToken();
    await this.tokens.replaceToken({
      userId: user.id,
      tokenHash: hashOpaqueToken(token),
      expiresAt: addMinutes(now, this.config.auth.emailVerificationTtlMinutes),
      now,
    });
    await this.email.send({ type: 'EMAIL_VERIFICATION', to: user.normalizedEmail, token });
  }
}
