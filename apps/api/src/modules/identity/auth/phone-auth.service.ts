import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG } from '../../../config/app-config.token.js';
import type { AppConfig } from '../../../config/env.js';
import type { OtpPurpose } from '../otp/otp-challenges.repository.js';
import { type OtpIssued, OtpService } from '../otp/otp.service.js';
import { type IssuedTokens, SessionService } from '../sessions/session.service.js';
import type { ClientContext } from '../sessions/session.types.js';
import { SessionsRepository } from '../sessions/sessions.repository.js';
import { AuthError } from '../shared/auth-error.js';
import { addMinutes, Clock } from '../shared/clock.js';
import { PasswordHasher } from '../shared/password-hasher.js';
import { SecurityAuditLog } from '../shared/security-audit.js';
import { normalizeEmail } from '../users/normalize-email.js';
import { normalizePhone } from '../users/normalize-phone.js';
import type { UserAccount } from '../users/user.types.js';
import { type PhoneMemberInput, UsersRepository } from '../users/users.repository.js';

export interface PhoneRegistrationInput {
  fullName: string;
  phone: string;
  password: string;
  email: string | null;
}

export interface PhonePasswordLogin {
  phone: string;
  password: string;
  remember: boolean;
}

export interface PhoneOtpLogin {
  phone: string;
  code: string;
  remember: boolean;
}

/** Mục đích OTP mà người chưa đăng nhập được yêu cầu (CHANGE_PHONE cần đăng nhập). */
export type PublicOtpPurpose = Extract<OtpPurpose, 'REGISTER' | 'LOGIN' | 'RESET_PASSWORD'>;

/** Số đã qua schema nên luôn hợp lệ; phòng thủ thêm để không bao giờ lưu số sai định dạng. */
function requirePhone(phone: string): string {
  const normalized = normalizePhone(phone);
  if (!normalized) throw new AuthError('AUTH_INVALID_CREDENTIALS');
  return normalized;
}

/**
 * Đăng ký, xác minh, đăng nhập (mật khẩu hoặc OTP) và quên mật khẩu bằng số điện thoại.
 * Mọi phản hồi công khai giống nhau dù số có tài khoản hay không.
 */
@Injectable()
export class PhoneAuthService {
  constructor(
    @Inject(UsersRepository) private readonly users: UsersRepository,
    @Inject(SessionsRepository) private readonly sessionRecords: SessionsRepository,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(OtpService) private readonly otp: OtpService,
    @Inject(PasswordHasher) private readonly hasher: PasswordHasher,
    @Inject(SecurityAuditLog) private readonly audit: SecurityAuditLog,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /**
   * Tạo tài khoản MEMBER chờ xác minh và gửi OTP. Số đã có tài khoản hoạt động: chủ số nhận SMS báo
   * "đã có tài khoản", người gọi nhận phản hồi y hệt. Đăng ký lại số chưa xác minh thì ghi đè thông tin cũ.
   */
  async register(input: PhoneRegistrationInput, client: ClientContext): Promise<OtpIssued> {
    const normalizedPhone = requirePhone(input.phone);
    // Luôn hash trước để thời gian phản hồi không phụ thuộc số đã tồn tại hay chưa.
    const passwordHash = await this.hasher.hash(input.password);
    const email = input.email?.trim() || null;
    const member: PhoneMemberInput = {
      phone: input.phone.trim(),
      normalizedPhone,
      passwordHash,
      displayName: input.fullName.trim(),
      email,
      normalizedEmail: email ? normalizeEmail(email) : null,
    };

    const existing = await this.users.findByNormalizedPhone(normalizedPhone);
    if (existing && !this.isPendingPhone(existing)) {
      return this.otp.issue({
        purpose: 'REGISTER',
        phone: normalizedPhone,
        userId: null,
        deliver: existing.status === 'ACTIVE' ? 'ACCOUNT_ALREADY_EXISTS' : null,
        ipAddress: client.ipAddress,
      });
    }

    let userId: string | null = null;
    if (existing) {
      if (await this.users.replacePendingPhoneMember(existing.id, member)) userId = existing.id;
    } else {
      const created = await this.users.createPendingPhoneMember(member);
      if (created) {
        userId = created.id;
        await this.audit.record({ type: 'USER_REGISTERED', userId, ...client });
      }
    }
    return this.otp.issue({
      purpose: 'REGISTER',
      phone: normalizedPhone,
      userId,
      deliver: userId ? 'OTP' : null,
      ipAddress: client.ipAddress,
    });
  }

  /** Gửi (lại) mã. Chỉ gửi SMS thật khi số có tài khoản phù hợp với mục đích. */
  async sendOtp(purpose: PublicOtpPurpose, phone: string, client: ClientContext): Promise<OtpIssued> {
    const normalizedPhone = requirePhone(phone);
    const user = await this.users.findByNormalizedPhone(normalizedPhone);
    const eligible =
      user !== null && (purpose === 'REGISTER' ? this.isPendingPhone(user) : user.status === 'ACTIVE');

    const issued = await this.otp.issue({
      purpose,
      phone: normalizedPhone,
      userId: eligible ? user.id : null,
      deliver: eligible ? 'OTP' : null,
      ipAddress: client.ipAddress,
    });
    if (eligible) await this.audit.record({ type: 'OTP_REQUESTED', userId: user.id, reason: purpose, ...client });
    return issued;
  }

  /**
   * Xác minh OTP đăng ký: kích hoạt tài khoản và đăng nhập luôn.
   * Cần cả mã (chủ số) lẫn mật khẩu đang lưu (người đăng ký). Thiếu một trong hai thì không kích hoạt: người khác
   * đăng ký đè số chưa xác minh (đổi mật khẩu) không chiếm được tài khoản khi chủ số nhập mã.
   */
  async verifyRegistration(phone: string, code: string, password: string, client: ClientContext): Promise<IssuedTokens> {
    // Mã được kiểm tra trước để mọi lần đoán đều tính vào giới hạn 5 lượt của mã.
    const userId = await this.verifyOtp('REGISTER', phone, code, client);
    const pending = await this.users.findById(userId);
    const passwordHash = pending && this.isPendingPhone(pending) ? pending.passwordHash : null;
    const passwordMatches = passwordHash
      ? await this.hasher.verify(passwordHash, password)
      : (await this.hasher.verifyAgainstDummy(password), false);
    // Kích hoạt có điều kiện: mật khẩu không bị đổi giữa lúc kiểm tra và lúc kích hoạt (chặn race đăng ký đè).
    const now = this.clock.now();
    if (!passwordMatches || !passwordHash || !(await this.users.activatePendingPhoneMember(userId, now, passwordHash))) {
      await this.audit.record({ type: 'OTP_VERIFICATION_FAILED', userId, reason: 'REGISTER_PASSWORD_MISMATCH', ...client });
      throw new AuthError('AUTH_INVALID_CREDENTIALS');
    }
    await this.audit.record({ type: 'PHONE_VERIFIED', userId, ...client });
    return this.startSession(await this.requireActive(userId), client, true);
  }

  async loginWithPassword(input: PhonePasswordLogin, client: ClientContext): Promise<IssuedTokens> {
    const normalizedPhone = normalizePhone(input.phone);
    const user = normalizedPhone ? await this.users.findByNormalizedPhone(normalizedPhone) : null;
    const now = this.clock.now();

    if (!user) {
      await this.hasher.verifyAgainstDummy(input.password);
      await this.audit.record({ type: 'LOGIN_FAILED', reason: 'UNKNOWN_PHONE', ...client });
      throw new AuthError('AUTH_INVALID_CREDENTIALS');
    }
    // Đang bị khóa: phản hồi giống sai mật khẩu (không tiết lộ), kể cả khi mật khẩu đúng.
    if (user.lockedUntil && user.lockedUntil > now) {
      await this.hasher.verifyAgainstDummy(input.password);
      await this.audit.record({ type: 'LOGIN_FAILED', userId: user.id, reason: 'LOCKED', ...client });
      throw new AuthError('AUTH_INVALID_CREDENTIALS');
    }
    if (!(await this.hasher.verify(user.passwordHash, input.password))) {
      const { maxFailedLogins, lockMinutes } = this.config.auth.lockout;
      const locked = await this.users.recordFailedLogin(user.id, maxFailedLogins, addMinutes(now, lockMinutes));
      await this.audit.record({ type: locked ? 'LOGIN_LOCKED' : 'LOGIN_FAILED', userId: user.id, reason: 'WRONG_PASSWORD', ...client });
      throw new AuthError('AUTH_INVALID_CREDENTIALS');
    }
    if (user.status === 'PENDING_VERIFICATION') throw new AuthError('AUTH_PHONE_NOT_VERIFIED');
    if (user.status !== 'ACTIVE') throw new AuthError('AUTH_ACCOUNT_DISABLED');

    return this.startSession(user, client, input.remember);
  }

  /** Đăng nhập bằng OTP; vẫn dùng được khi đăng nhập bằng mật khẩu đang bị khóa tạm. */
  async loginWithOtp(input: PhoneOtpLogin, client: ClientContext): Promise<IssuedTokens> {
    const userId = await this.verifyOtp('LOGIN', input.phone, input.code, client);
    return this.startSession(await this.requireActive(userId), client, input.remember);
  }

  /** Đặt lại mật khẩu bằng OTP; thu hồi mọi phiên, không tự đăng nhập. */
  async resetPassword(phone: string, code: string, newPassword: string, client: ClientContext): Promise<void> {
    const userId = await this.verifyOtp('RESET_PASSWORD', phone, code, client);
    await this.users.updatePassword(userId, await this.hasher.hash(newPassword));
    await this.sessionRecords.revokeAllForUser(userId, 'PASSWORD_RESET', this.clock.now());
    await this.audit.record({ type: 'PASSWORD_RESET_COMPLETED', userId, ...client });
  }

  private async verifyOtp(purpose: OtpPurpose, phone: string, code: string, client: ClientContext): Promise<string> {
    try {
      return await this.otp.verify(purpose, requirePhone(phone), code);
    } catch (error) {
      await this.audit.record({ type: 'OTP_VERIFICATION_FAILED', reason: purpose, ...client });
      throw error instanceof AuthError && error.code === 'AUTH_INVALID_CREDENTIALS' ? new AuthError('OTP_INVALID') : error;
    }
  }

  private async requireActive(userId: string): Promise<UserAccount> {
    const user = await this.users.findById(userId);
    if (!user || user.status !== 'ACTIVE') throw new AuthError('AUTH_ACCOUNT_DISABLED');
    return user;
  }

  private async startSession(user: UserAccount, client: ClientContext, remember: boolean): Promise<IssuedTokens> {
    const tokens = await this.sessions.issue(user, client, { remember });
    await this.users.recordLogin(user.id, this.clock.now());
    await this.audit.record({ type: 'LOGIN_SUCCEEDED', userId: user.id, sessionId: tokens.sessionId, ...client });
    return tokens;
  }

  private isPendingPhone(user: UserAccount): boolean {
    return user.status === 'PENDING_VERIFICATION' && user.phoneVerifiedAt === null;
  }
}
