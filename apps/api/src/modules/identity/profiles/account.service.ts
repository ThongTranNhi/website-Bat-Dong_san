import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG } from '../../../config/app-config.token.js';
import type { AppConfig } from '../../../config/env.js';
import { SecurityNotifier } from '../email/security-notifier.js';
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
import type { CurrentUserView, DemoVerificationStep, UserAccount } from '../users/user.types.js';
import { type ProfileChanges, UsersRepository } from '../users/users.repository.js';

export interface ProfileUpdate {
  fullName?: string;
  /**
   * Chỉ dùng để GỠ email (chuỗi rỗng / `null`) hoặc gửi lại đúng email hiện tại. Gắn email mới đi qua
   * `requestEmailChange` + `confirmEmailChange` (mã gửi tới email mới).
   */
  email?: string | null;
  /** Cần khi gỡ email đã xác minh. */
  currentPassword?: string;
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
    @Inject(SecurityNotifier) private readonly notifier: SecurityNotifier,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /**
   * Business Demo: ghi nhận hoàn thành một bước xác minh MINH HỌA (email hoặc CCCD) cho chính tài khoản đang đăng nhập.
   * Không gửi email / OTP, không nhận hay lưu dữ liệu giấy tờ, không đổi emailVerifiedAt / phoneVerifiedAt, role hay
   * thông tin đăng nhập. Tắt DEMO_MODE thì endpoint như không tồn tại (404).
   */
  async completeDemoVerification(user: UserAccount, step: DemoVerificationStep, client: ClientContext): Promise<CurrentUserView> {
    if (!this.config.demoMode) throw new AuthError('DEMO_MODE_DISABLED');
    if (step === 'EMAIL' && !user.email) throw new AuthError('PROFILE_EMAIL_NOT_SET');
    await this.users.completeDemoVerification(user.id, step, this.clock.now());
    await this.audit.record({ type: 'DEMO_VERIFICATION_COMPLETED', userId: user.id, reason: step, ...client });
    return this.profile(user.id);
  }

  async profile(userId: string): Promise<CurrentUserView> {
    return toCurrentUserView(await this.reload(userId));
  }

  async updateProfile(user: UserAccount, update: ProfileUpdate, client: ClientContext): Promise<CurrentUserView> {
    const changes: ProfileChanges = {};
    if (update.fullName !== undefined) changes.displayName = update.fullName.trim();
    let removingVerifiedEmail = false;
    if (update.email !== undefined) {
      const email = update.email?.trim() || null;
      if (email) {
        // Email mới chỉ được gắn sau khi chứng minh sở hữu (mã gửi tới email mới).
        if (normalizeEmail(email) !== user.normalizedEmail) throw new AuthError('PROFILE_EMAIL_CHANGE_NEEDS_CODE');
      } else if (user.normalizedEmail) {
        // Không gỡ định danh đã xác minh cuối cùng (tài khoản phải còn số đã xác minh).
        if (!user.normalizedPhone || !user.phoneVerifiedAt) throw new AuthError('PROFILE_EMAIL_REQUIRED');
        changes.email = null;
        removingVerifiedEmail = user.emailVerifiedAt !== null;
      }
    }
    // Email đã xác minh là kênh khôi phục: gỡ cần mật khẩu, để phiên bị đánh cắp không cắt được đường khôi phục.
    if (removingVerifiedEmail) await this.requirePassword(user, update.currentPassword, 'REMOVE_EMAIL_WRONG_CURRENT', client);
    await this.users.updateProfile(user.id, changes);
    await this.audit.record({ type: 'PROFILE_UPDATED', userId: user.id, ...client });
    if (removingVerifiedEmail) await this.notifier.emailChanged(user);
    return this.profile(user.id);
  }

  /**
   * Bước 1 đổi / thêm email: cần mật khẩu hiện tại, rồi gửi mã VERIFY_EMAIL tới EMAIL MỚI. Email chưa được gắn vào tài khoản
   * cho tới khi nhập đúng mã. Email đã xác minh ở tài khoản khác: phản hồi y hệt nhưng không gửi (không dò được email).
   */
  async requestEmailChange(user: UserAccount, newEmail: string, currentPassword: string, client: ClientContext): Promise<OtpIssued> {
    await this.requirePassword(user, currentPassword, 'CHANGE_EMAIL_WRONG_CURRENT', client);
    const normalized = normalizeEmail(newEmail);
    if (normalized === user.normalizedEmail && user.emailVerifiedAt) throw new AuthError('PROFILE_EMAIL_ALREADY_VERIFIED');
    const holder = await this.users.findByNormalizedEmail(normalized);
    // Gắn được khi email còn trống, là của chính tài khoản này, hoặc đang nằm chưa xác minh ở tài khoản có số điện thoại.
    const eligible = !holder || holder.id === user.id || (!holder.emailVerifiedAt && holder.normalizedPhone !== null);
    const issued = await this.otp.issueEmail({
      purpose: 'VERIFY_EMAIL',
      email: normalized,
      userId: eligible ? user.id : null,
      recipientName: null, // địa chỉ chưa xác minh: không chèn dữ liệu của tài khoản
      ipAddress: client.ipAddress,
      conceal: true, // email đủ điều kiện và email đã thuộc tài khoản khác phải phản hồi như nhau
    });
    if (eligible) await this.audit.record({ type: 'OTP_REQUESTED', userId: user.id, reason: 'EMAIL_CHANGE', ...client });
    return issued;
  }

  /**
   * Bước 2 đổi / thêm email: mã đúng (gửi tới email mới, cho đúng tài khoản này) → gắn email mới, đã xác minh. Nếu email
   * đang nằm chưa xác minh ở tài khoản khác thì được gỡ khỏi đó trong cùng transaction (đã chứng minh sở hữu).
   * Email cũ đã xác minh nhận email báo thay đổi.
   */
  async confirmEmailChange(user: UserAccount, newEmail: string, code: string, client: ClientContext): Promise<CurrentUserView> {
    const normalized = normalizeEmail(newEmail);
    await this.otp.verifyEmail('VERIFY_EMAIL', normalized, code, user.id);
    if (!(await this.users.claimEmail(user.id, { email: newEmail.trim(), normalizedEmail: normalized }, this.clock.now()))) {
      throw new AuthError('PROFILE_EMAIL_TAKEN');
    }
    await this.audit.record({ type: 'EMAIL_VERIFIED', userId: user.id, reason: 'EMAIL_CHANGED', ...client });
    if (user.emailVerifiedAt && user.normalizedEmail !== normalized) await this.notifier.emailChanged(user);
    return this.profile(user.id);
  }

  private async requirePassword(user: UserAccount, password: string | undefined, reason: string, client: ClientContext): Promise<void> {
    if (password && (await this.hasher.verify(user.passwordHash, password))) return;
    await this.audit.record({ type: 'LOGIN_FAILED', userId: user.id, reason, ...client });
    throw new AuthError('AUTH_CURRENT_PASSWORD_INVALID');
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
    await this.otp.verify('CHANGE_PHONE', normalized, code, user.id);
    if (!(await this.users.changePhone(user.id, newPhone.trim(), normalized, this.clock.now()))) {
      throw new AuthError('OTP_INVALID');
    }
    await this.audit.record({ type: 'PHONE_CHANGED', userId: user.id, ...client });
    return this.profile(user.id);
  }

  /**
   * Gửi mã xác minh tới email hiện tại của tài khoản (tài khoản cũ đăng ký bằng số điện thoại, hoặc vừa đổi email).
   * Email đã xác minh mới dùng được để đăng nhập bằng mã và khôi phục mật khẩu.
   */
  async requestEmailVerification(user: UserAccount, client: ClientContext): Promise<OtpIssued> {
    if (!user.normalizedEmail) throw new AuthError('PROFILE_EMAIL_NOT_SET');
    if (user.emailVerifiedAt) throw new AuthError('PROFILE_EMAIL_ALREADY_VERIFIED');
    const issued = await this.otp.issueEmail({
      purpose: 'VERIFY_EMAIL',
      email: user.normalizedEmail,
      userId: user.id,
      recipientName: user.displayName,
      ipAddress: client.ipAddress,
    });
    await this.audit.record({ type: 'OTP_REQUESTED', userId: user.id, reason: 'EMAIL_VERIFY_EMAIL', ...client });
    return issued;
  }

  /** Xác nhận mã: đánh dấu email đã xác minh (chỉ khi email chưa bị đổi kể từ lúc gửi mã). */
  async confirmEmailVerification(user: UserAccount, code: string, client: ClientContext): Promise<CurrentUserView> {
    if (!user.normalizedEmail) throw new AuthError('PROFILE_EMAIL_NOT_SET');
    await this.otp.verifyEmail('VERIFY_EMAIL', user.normalizedEmail, code, user.id);
    if (!(await this.users.markEmailVerified(user.id, user.normalizedEmail, this.clock.now()))) {
      throw new AuthError('OTP_INVALID');
    }
    await this.audit.record({ type: 'EMAIL_VERIFIED', userId: user.id, ...client });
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
    await this.notifier.passwordChanged(user);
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
