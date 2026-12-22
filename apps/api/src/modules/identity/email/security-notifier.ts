import { Inject, Injectable, Logger } from '@nestjs/common';
import { Clock } from '../shared/clock.js';
import { type AuthEmail, EmailSender, emailKind } from '../shared/email-sender.js';
import type { UserAccount } from '../users/user.types.js';

/**
 * Email thông báo (đăng ký thành công, đã đổi mật khẩu). Chỉ gửi tới email ĐÃ xác minh của tài khoản, và chỉ
 * "cố gắng" gửi: lỗi gửi hay hết hạn mức chỉ được ghi log, không làm hỏng thao tác chính của người dùng.
 */
@Injectable()
export class SecurityNotifier {
  private readonly logger = new Logger(SecurityNotifier.name);

  constructor(
    @Inject(EmailSender) private readonly email: EmailSender,
    @Inject(Clock) private readonly clock: Clock,
  ) {}

  /** Báo mật khẩu vừa được đổi hoặc đặt lại. */
  async passwordChanged(user: UserAccount): Promise<void> {
    if (!this.canEmail(user)) return;
    await this.trySend({ type: 'PASSWORD_CHANGED', to: user.normalizedEmail!, recipientName: user.displayName, changedAt: this.clock.now() });
  }

  /** Báo tới email CŨ (đã xác minh) rằng email tài khoản vừa bị đổi hoặc gỡ. `user` là trạng thái trước khi đổi. */
  async emailChanged(user: UserAccount): Promise<void> {
    if (!this.canEmail(user)) return;
    await this.trySend({ type: 'EMAIL_CHANGED', to: user.normalizedEmail!, recipientName: user.displayName, changedAt: this.clock.now() });
  }

  /** Chào mừng sau khi đăng ký và xác minh email thành công. */
  async welcome(user: UserAccount): Promise<void> {
    if (!this.canEmail(user)) return;
    await this.trySend({ type: 'WELCOME', to: user.normalizedEmail!, recipientName: user.displayName });
  }

  private canEmail(user: UserAccount): boolean {
    return user.normalizedEmail !== null && user.emailVerifiedAt !== null;
  }

  private async trySend(email: AuthEmail): Promise<void> {
    try {
      await this.email.send(email);
    } catch (error) {
      const code = error instanceof Error && 'code' in error ? String((error as { code: unknown }).code) : 'unknown';
      this.logger.warn(`Không gửi được email thông báo ${emailKind(email)} (${code})`);
    }
  }
}
