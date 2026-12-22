import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG } from '../../../config/app-config.token.js';
import type { AppConfig } from '../../../config/env.js';
import { emailDeliveryEnabled } from '../email/email-provider.js';
import { type IssuedTokens, SessionService } from '../sessions/session.service.js';
import type { ClientContext } from '../sessions/session.types.js';
import { AuthError } from '../shared/auth-error.js';
import { addMinutes, Clock } from '../shared/clock.js';
import { PasswordHasher } from '../shared/password-hasher.js';
import { SecurityAuditLog } from '../shared/security-audit.js';
import { normalizeEmail } from '../users/normalize-email.js';
import { normalizePhone } from '../users/normalize-phone.js';
import type { UserAccount } from '../users/user.types.js';
import { UsersRepository } from '../users/users.repository.js';

export interface LoginInput {
  /** Email hoặc số điện thoại Việt Nam (mọi cách viết normalizePhone chấp nhận). */
  identifier: string;
  password: string;
  /**
   * "Ghi nhớ đăng nhập": `true` cookie refresh lâu dài; `false` phiên ngắn, hết khi đóng trình duyệt.
   * Bỏ trống = lâu dài (giữ hành vi cũ của /auth/login cho client không gửi trường này).
   */
  remember?: boolean;
}

/** Định danh có chứa "@" là email, còn lại thử đọc như số điện thoại. */
function identifierKind(identifier: string): 'email' | 'phone' {
  return identifier.includes('@') ? 'email' : 'phone';
}

/**
 * Đăng nhập bằng email hoặc số điện thoại + mật khẩu, dùng chung cho /auth/login và /auth/phone/login.
 * - Định danh không tồn tại và sai mật khẩu trả cùng một lỗi, cùng tốn một lần verify Argon2.
 * - Sai mật khẩu `maxFailedLogins` lần liên tiếp thì khóa đăng nhập bằng mật khẩu `lockMinutes` phút; đang khóa
 *   thì phản hồi giống sai mật khẩu (không tiết lộ). Đăng nhập bằng OTP vẫn dùng được khi đang khóa. Chỉ khóa tài khoản
 *   có email / số đã xác minh với kênh gửi mã đang bật, để khóa không chặn hẳn chủ tài khoản.
 * - Trạng thái tài khoản (chưa xác minh, bị khóa) chỉ được báo khi mật khẩu đúng.
 * - Chỉ email / số ĐÃ xác minh mới là định danh đăng nhập của tài khoản đã kích hoạt: email / số chưa xác minh
 *   (người dùng tự điền, chưa chứng minh sở hữu) được xử lý như không tồn tại. Tài khoản còn chờ xác minh vẫn tìm được
 *   bằng định danh đã đăng ký, để báo "chưa xác minh" sau khi đúng mật khẩu. Ngoại lệ: DEMO_MODE, tài khoản đăng ký
 *   Demo đăng nhập được bằng email chưa xác minh.
 */
@Injectable()
export class LoginService {
  constructor(
    @Inject(UsersRepository) private readonly users: UsersRepository,
    @Inject(PasswordHasher) private readonly hasher: PasswordHasher,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(SecurityAuditLog) private readonly audit: SecurityAuditLog,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async login(input: LoginInput, client: ClientContext): Promise<IssuedTokens> {
    const startedAt = Date.now();
    try {
      return await this.attempt(input, client);
    } catch (error) {
      // Mọi lần thất bại (định danh không tồn tại / chưa xác minh, sai mật khẩu, đang khóa, chưa kích hoạt) trả lời sau
      // cùng một khoảng tối thiểu: sai mật khẩu phải ghi bộ đếm vào database nên vốn chậm hơn định danh không tồn tại.
      const remaining = this.config.auth.lockout.failureFloorMs - (Date.now() - startedAt);
      if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining));
      throw error;
    }
  }

  private async attempt(input: LoginInput, client: ClientContext): Promise<IssuedTokens> {
    const kind = identifierKind(input.identifier);
    const user = await this.findByIdentifier(input.identifier);
    const now = this.clock.now();

    if (!user) {
      await this.hasher.verifyAgainstDummy(input.password);
      await this.audit.record({ type: 'LOGIN_FAILED', reason: kind === 'email' ? 'UNKNOWN_EMAIL' : 'UNKNOWN_PHONE', ...client });
      throw new AuthError('AUTH_INVALID_CREDENTIALS');
    }
    // Chỉ khóa tài khoản còn đường vào khác (mã email / SMS); nếu không, khóa sẽ giúp người lạ chặn hẳn chủ tài khoản
    // chỉ bằng cách đoán sai mật khẩu. Khi đó vẫn còn giới hạn tần suất theo IP.
    const lockable = this.canRecoverByCode(user);
    if (lockable && user.lockedUntil && user.lockedUntil > now) {
      await this.hasher.verifyAgainstDummy(input.password);
      await this.audit.record({ type: 'LOGIN_FAILED', userId: user.id, reason: 'LOCKED', ...client });
      throw new AuthError('AUTH_INVALID_CREDENTIALS');
    }
    if (!(await this.hasher.verify(user.passwordHash, input.password))) {
      const { maxFailedLogins, lockMinutes } = this.config.auth.lockout;
      const locked = lockable && (await this.users.recordFailedLogin(user.id, maxFailedLogins, addMinutes(now, lockMinutes)));
      await this.audit.record({ type: locked ? 'LOGIN_LOCKED' : 'LOGIN_FAILED', userId: user.id, reason: 'WRONG_PASSWORD', ...client });
      throw new AuthError('AUTH_INVALID_CREDENTIALS');
    }

    if (user.status === 'PENDING_VERIFICATION') {
      await this.audit.record({ type: 'LOGIN_FAILED', userId: user.id, reason: 'NOT_VERIFIED', ...client });
      // Đăng nhập bằng số và có SMS: kích hoạt bằng SMS (email nhập kèm ở luồng số chưa được kiểm chứng, có thể sai).
      // Còn lại: tài khoản có email kích hoạt bằng mã email.
      const bySms = kind === 'phone' && (this.config.sms.provider !== 'none' || !user.normalizedEmail);
      throw new AuthError(bySms ? 'AUTH_PHONE_NOT_VERIFIED' : 'AUTH_EMAIL_NOT_VERIFIED');
    }
    if (user.status !== 'ACTIVE') {
      await this.audit.record({ type: 'LOGIN_FAILED', userId: user.id, reason: 'ACCOUNT_INACTIVE', ...client });
      throw new AuthError('AUTH_ACCOUNT_DISABLED');
    }
    return this.startSession(user, client, input.remember);
  }

  /** Tạo phiên đăng nhập, ghi thời điểm đăng nhập (xóa bộ đếm sai mật khẩu) và nhật ký bảo mật. */
  async startSession(user: UserAccount, client: ClientContext, remember?: boolean): Promise<IssuedTokens> {
    const tokens = await this.sessions.issue(user, client, { remember });
    await this.users.recordLogin(user.id, this.clock.now());
    await this.audit.record({ type: 'LOGIN_SUCCEEDED', userId: user.id, sessionId: tokens.sessionId, ...client });
    return tokens;
  }

  /** Tài khoản đăng nhập được bằng mã (email hoặc SMS đã xác minh, kênh đang bật)? */
  private canRecoverByCode(user: UserAccount): boolean {
    const byEmail = user.emailVerifiedAt !== null && emailDeliveryEnabled(this.config);
    const bySms = user.phoneVerifiedAt !== null && this.config.sms.provider !== 'none';
    return byEmail || bySms;
  }

  private async findByIdentifier(identifier: string): Promise<UserAccount | null> {
    const kind = identifierKind(identifier);
    const phone = kind === 'phone' ? normalizePhone(identifier) : null;
    const user =
      kind === 'email' ? await this.users.findByNormalizedEmail(normalizeEmail(identifier)) : phone ? await this.users.findByNormalizedPhone(phone) : null;
    if (!user || user.status === 'PENDING_VERIFICATION') return user;
    const verified = kind === 'email' ? user.emailVerifiedAt : user.phoneVerifiedAt;
    // Business Demo: tài khoản đăng ký không OTP đăng nhập bằng email + mật khẩu (email là định danh duy nhất của họ,
    // không ai khác giữ được vì email là duy nhất). Chỉ khi DEMO_MODE còn bật; số điện thoại chưa xác minh vẫn không dùng được.
    const demoEmail = kind === 'email' && this.config.demoMode && user.demoRegisteredAt !== null;
    return verified || demoEmail ? user : null;
  }
}
