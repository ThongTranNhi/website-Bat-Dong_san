import { Inject, Injectable } from '@nestjs/common';
import { type OtpIssued, OtpService } from '../otp/otp.service.js';
import type { ClientContext } from '../sessions/session.types.js';
import { SessionsRepository } from '../sessions/sessions.repository.js';
import { AuthError } from '../shared/auth-error.js';
import { Clock } from '../shared/clock.js';
import { PasswordHasher } from '../shared/password-hasher.js';
import { SecurityAuditLog } from '../shared/security-audit.js';
import { toCurrentUserView } from '../users/current-user-view.js';
import { normalizeEmail } from '../users/normalize-email.js';
import { normalizePhone } from '../users/normalize-phone.js';
import type { CurrentUserView, UserAccount } from '../users/user.types.js';
import { type ProfileChanges, UsersRepository } from '../users/users.repository.js';

export interface ProfileUpdate {
  fullName?: string;
  /** Chuỗi rỗng hoặc `null` để xóa email. */
  email?: string | null;
}

/** Hồ sơ và bảo mật tài khoản của chính người dùng đang đăng nhập. */
@Injectable()
export class AccountService {
  constructor(
    @Inject(UsersRepository) private readonly users: UsersRepository,
    @Inject(SessionsRepository) private readonly sessions: SessionsRepository,
    @Inject(OtpService) private readonly otp: OtpService,
    @Inject(PasswordHasher) private readonly hasher: PasswordHasher,
    @Inject(SecurityAuditLog) private readonly audit: SecurityAuditLog,
    @Inject(Clock) private readonly clock: Clock,
  ) {}

  async profile(userId: string): Promise<CurrentUserView> {
    return toCurrentUserView(await this.reload(userId));
  }

  async updateProfile(user: UserAccount, update: ProfileUpdate, client: ClientContext): Promise<CurrentUserView> {
    const changes: ProfileChanges = {};
    if (update.fullName !== undefined) changes.displayName = update.fullName.trim();
    if (update.email !== undefined) {
      const email = update.email?.trim() || null;
      if (!email && !user.normalizedPhone) throw new AuthError('PROFILE_EMAIL_REQUIRED'); // không xóa định danh cuối cùng
      changes.email = email ? { email, normalizedEmail: normalizeEmail(email) } : null;
    }
    if ((await this.users.updateProfile(user.id, changes)) === 'EMAIL_TAKEN') {
      throw new AuthError('PROFILE_EMAIL_TAKEN');
    }
    await this.audit.record({ type: 'PROFILE_UPDATED', userId: user.id, ...client });
    return this.profile(user.id);
  }

  /**
   * Gửi OTP tới số mới. Số không hợp lệ để đổi (trùng số hiện tại hoặc đã thuộc tài khoản khác) vẫn nhận
   * phản hồi y hệt nhưng không có SMS, để không dò được số nào đã đăng ký.
   */
  async requestPhoneChange(user: UserAccount, newPhone: string, client: ClientContext): Promise<OtpIssued> {
    const normalized = this.requirePhone(newPhone);
    const owner = await this.users.findByNormalizedPhone(normalized);
    const eligible = owner === null;
    return this.otp.issue({
      purpose: 'CHANGE_PHONE',
      phone: normalized,
      userId: eligible ? user.id : null,
      deliver: eligible ? 'OTP' : null,
      ipAddress: client.ipAddress,
    });
  }

  async confirmPhoneChange(user: UserAccount, newPhone: string, code: string, client: ClientContext): Promise<CurrentUserView> {
    const normalized = this.requirePhone(newPhone);
    const confirmedUserId = await this.otp.verify('CHANGE_PHONE', normalized, code);
    if (confirmedUserId !== user.id) throw new AuthError('OTP_INVALID');
    if (!(await this.users.changePhone(user.id, newPhone.trim(), normalized, this.clock.now()))) {
      throw new AuthError('OTP_INVALID');
    }
    await this.audit.record({ type: 'PHONE_CHANGED', userId: user.id, ...client });
    return this.profile(user.id);
  }

  /** Đổi mật khẩu: cần mật khẩu hiện tại; thu hồi mọi phiên khác, giữ phiên đang dùng. */
  async changePassword(
    user: UserAccount,
    currentSessionId: string,
    currentPassword: string,
    newPassword: string,
    client: ClientContext,
  ): Promise<void> {
    if (!(await this.hasher.verify(user.passwordHash, currentPassword))) {
      await this.audit.record({ type: 'LOGIN_FAILED', userId: user.id, reason: 'CHANGE_PASSWORD_WRONG_CURRENT', ...client });
      throw new AuthError('AUTH_CURRENT_PASSWORD_INVALID');
    }
    await this.users.updatePassword(user.id, await this.hasher.hash(newPassword));

    const now = this.clock.now();
    const current = await this.sessions.findById(currentSessionId);
    for (const session of await this.sessions.listActiveForUser(user.id, now)) {
      if (session.tokenFamily !== current?.tokenFamily) {
        await this.sessions.revokeFamily(session.tokenFamily, 'PASSWORD_RESET', now);
      }
    }
    await this.audit.record({ type: 'PASSWORD_CHANGED', userId: user.id, sessionId: currentSessionId, ...client });
  }

  /** Ghi nhận yêu cầu xóa tài khoản; quản trị viên xử lý theo chính sách lưu trữ dữ liệu. */
  async requestDeletion(user: UserAccount, client: ClientContext): Promise<CurrentUserView> {
    await this.users.requestDeletion(user.id, this.clock.now());
    await this.audit.record({ type: 'ACCOUNT_DELETION_REQUESTED', userId: user.id, ...client });
    return this.profile(user.id);
  }

  private requirePhone(phone: string): string {
    const normalized = normalizePhone(phone);
    if (!normalized) throw new AuthError('OTP_INVALID');
    return normalized;
  }

  private async reload(userId: string): Promise<UserAccount> {
    const user = await this.users.findById(userId);
    if (!user) throw new AuthError('AUTH_TOKEN_INVALID');
    return user;
  }
}
