import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG } from '../../../config/app-config.token.js';
import type { AppConfig } from '../../../config/env.js';
import { SecurityNotifier } from '../email/security-notifier.js';
import { type OtpIssued, OtpService } from '../otp/otp.service.js';
import type { IssuedTokens } from '../sessions/session.service.js';
import type { ClientContext } from '../sessions/session.types.js';
import { SessionsRepository } from '../sessions/sessions.repository.js';
import { AuthError } from '../shared/auth-error.js';
import { Clock } from '../shared/clock.js';
import type { OtpEmailPurpose } from '../shared/email-sender.js';
import { PasswordHasher } from '../shared/password-hasher.js';
import { SecurityAuditLog } from '../shared/security-audit.js';
import { normalizeEmail } from '../users/normalize-email.js';
import { normalizePhone } from '../users/normalize-phone.js';
import type { UserAccount } from '../users/user.types.js';
import { type EmailMemberInput, UsersRepository } from '../users/users.repository.js';
import { LoginService } from './login.service.js';

export interface EmailRegistrationInput {
  fullName: string;
  email: string;
  phone: string;
  password: string;
}

export interface EmailOtpLogin {
  email: string;
  code: string;
  remember: boolean;
}

/**
 * Kết quả đăng ký: gửi mã xác minh tới email (xác thực thật), hoặc — chế độ Business Demo — tài khoản đã kích hoạt
 * và đăng nhập ngay, không OTP.
 */
export type RegistrationResult = { kind: 'CODE_SENT'; issued: OtpIssued } | { kind: 'SIGNED_IN'; tokens: IssuedTokens };

/** Mục đích mã email mà người chưa đăng nhập được yêu cầu (VERIFY_EMAIL cần đăng nhập). */
export type PublicEmailOtpPurpose = Extract<OtpEmailPurpose, 'REGISTER' | 'LOGIN' | 'RESET_PASSWORD'>;

/** Trường bị trùng khi đăng ký, trả cho frontend dạng `field=email` / `field=phone` để báo lỗi dưới từng ô. */
type TakenField = 'email' | 'phone';

/** Tài khoản còn chờ xác minh, chưa xác minh email lẫn số điện thoại: đăng ký lại thì được ghi đè. */
function isPendingUnverified(user: UserAccount): boolean {
  return user.status === 'PENDING_VERIFICATION' && user.emailVerifiedAt === null && user.phoneVerifiedAt === null;
}

/** Tài khoản đăng nhập được bằng mã email: đang hoạt động và email đã xác minh. */
function canUseEmailCode(user: UserAccount): boolean {
  return user.status === 'ACTIVE' && user.normalizedEmail !== null && user.emailVerifiedAt !== null;
}

/**
 * Xác thực chính bằng email + mã OTP gửi qua email (Resend):
 * đăng ký 2 bước, đăng nhập bằng mã email, quên mật khẩu bằng mã email.
 * - Đăng ký báo rõ email / số ĐÃ XÁC MINH ở tài khoản khác (theo yêu cầu giao diện báo lỗi từng ô; có giới hạn tần suất).
 *   Email / số chưa xác minh ở tài khoản khác không chặn chủ thật; chỉ email được chuyển sang, sau khi nhập đúng mã.
 * - Gửi mã đăng nhập / đặt lại mật khẩu phản hồi giống nhau dù email có tài khoản hay không.
 * - Không bao giờ đánh dấu số điện thoại đã xác minh: số chỉ là thông tin liên hệ cho tới khi xác minh bằng SMS.
 */
@Injectable()
export class EmailAuthService {
  constructor(
    @Inject(UsersRepository) private readonly users: UsersRepository,
    @Inject(SessionsRepository) private readonly sessionRecords: SessionsRepository,
    @Inject(LoginService) private readonly login: LoginService,
    @Inject(OtpService) private readonly otp: OtpService,
    @Inject(PasswordHasher) private readonly hasher: PasswordHasher,
    @Inject(SecurityNotifier) private readonly notifier: SecurityNotifier,
    @Inject(SecurityAuditLog) private readonly audit: SecurityAuditLog,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /**
   * Chế độ Business Demo (DEMO_MODE): cùng các kiểm tra trùng như dưới, nhưng không gửi mã: tài khoản được kích hoạt
   * (demoRegisteredAt) và đăng nhập ngay. Email / số KHÔNG được đánh dấu đã xác minh. Vì không có bước chứng minh sở hữu,
   * email đã thuộc tài khoản khác (kể cả chưa xác minh) luôn báo trùng; không bao giờ chuyển email từ tài khoản khác.
   *
   * Bước 1 đăng ký: tạo (hoặc ghi đè) tài khoản MEMBER chờ xác minh và gửi mã tới email. Bước này KHÔNG sửa tài khoản
   * nào khác (người đăng ký chưa chứng minh gì):
   * - Email đã xác minh ở tài khoản khác → AUTH_ACCOUNT_EXISTS field=email.
   * - Số điện thoại ĐÃ XÁC MINH ở tài khoản khác → AUTH_ACCOUNT_EXISTS field=phone.
   *   Luồng email không chứng minh được quyền sở hữu số, nên không bao giờ gỡ số khỏi tài khoản khác.
   * - Số nằm CHƯA xác minh ở tài khoản khác (kể cả một tài khoản chờ khác): không chặn (người khác không chiếm trước được số của
   *   chủ thật bằng cách điền vào tài khoản của họ); tài khoản mới được tạo chưa có số liên hệ.
   * - Tài khoản CHỜ xác minh giữ email / số được ghi đè: kích hoạt về sau cần cả mã email lẫn mật khẩu mới.
   * - Email nằm CHƯA xác minh ở một tài khoản đã kích hoạt: tài khoản chờ được tạo chưa có email; email chỉ được
   *   chuyển sang khi người đăng ký nhập đúng mã gửi tới email đó (`verifyRegistration`).
   */
  async register(input: EmailRegistrationInput, client: ClientContext): Promise<RegistrationResult> {
    const demo = this.config.demoMode;
    const normalizedEmail = normalizeEmail(input.email);
    const normalizedPhone = normalizePhone(input.phone);
    if (!normalizedPhone) throw new AuthError('AUTH_INVALID_CREDENTIALS');
    // Không tạo tài khoản khi chắc chắn không gửi được mã (chế độ Demo không gửi mã).
    if (!demo) await this.otp.assertEmailAvailable();

    const passwordHash = await this.hasher.hash(input.password);
    const member: EmailMemberInput = {
      email: input.email.trim(),
      normalizedEmail,
      phone: input.phone.trim(),
      normalizedPhone,
      passwordHash,
      displayName: input.fullName.trim(),
    };

    const [byEmail, byPhone] = await Promise.all([
      this.users.findByNormalizedEmail(normalizedEmail),
      this.users.findByNormalizedPhone(normalizedPhone),
    ]);
    const pendingByEmail = byEmail && isPendingUnverified(byEmail) ? byEmail : null;
    const pendingByPhone = byPhone && isPendingUnverified(byPhone) ? byPhone : null;
    const taken: TakenField[] = [];
    if (byEmail?.emailVerifiedAt) taken.push('email');
    // Email chưa xác minh ở tài khoản đã kích hoạt / bị khóa: chưa gắn vào tài khoản chờ (xem `verifyRegistration`).
    const claimLater = byEmail !== null && !pendingByEmail;
    // Demo không có bước nhập mã để chứng minh sở hữu: email đã thuộc tài khoản khác là trùng.
    if (demo && claimLater && !taken.includes('email')) taken.push('email');
    // Số chưa xác minh ở tài khoản khác (đã kích hoạt / bị khóa, hoặc một tài khoản chờ khác với tài khoản chờ đang giữ
    // email): bỏ số khỏi tài khoản mới, không đụng tài khoản kia (chưa ai chứng minh sở hữu số). Nếu email cũng chưa gắn
    // được thì tài khoản mới không còn định danh nào, nên vẫn báo trùng số.
    const phoneElsewhere =
      byPhone !== null && (pendingByPhone ? pendingByEmail !== null && pendingByEmail.id !== pendingByPhone.id : true);
    // Demo: mọi số đều chưa xác minh, nên số đã thuộc tài khoản khác được báo trùng thay vì âm thầm bỏ khỏi tài khoản mới.
    const phoneHeldUnverified = !demo && phoneElsewhere && byPhone.phoneVerifiedAt === null && !claimLater;
    if (phoneElsewhere && !phoneHeldUnverified) taken.push('phone');
    if (taken.length > 0) throw this.takenError(taken);
    if (claimLater) Object.assign(member, { email: null, normalizedEmail: null });
    if (phoneHeldUnverified) Object.assign(member, { phone: null, normalizedPhone: null });
    const existing = pendingByEmail ?? pendingByPhone;

    let userId: string;
    if (existing) {
      if (!(await this.users.replacePendingMember(existing.id, member))) throw await this.conflict(normalizedEmail, normalizedPhone);
      userId = existing.id;
    } else {
      const created = await this.users.createPendingEmailMember(member);
      if (!created) throw await this.conflict(normalizedEmail, normalizedPhone);
      userId = created.id;
      await this.audit.record({ type: 'USER_REGISTERED', userId, ...(demo ? { reason: 'DEMO' } : {}), ...client });
    }

    if (demo) {
      // Kích hoạt có điều kiện (còn chờ, mật khẩu chưa bị đăng ký đè): gửi form hai lần chỉ tạo một tài khoản.
      const activated = await this.users.activateDemoMember(userId, this.clock.now(), passwordHash);
      const user = activated ? await this.users.findById(userId) : null;
      if (!user) throw await this.conflict(normalizedEmail, normalizedPhone);
      return { kind: 'SIGNED_IN', tokens: await this.login.startSession(user, client, true) };
    }

    const issued = await this.otp.issueEmail({
      purpose: 'REGISTER',
      email: normalizedEmail,
      userId,
      // Không chèn tên vào email gửi tới địa chỉ chưa xác minh: ô họ tên là chữ do người gọi API tự nhập,
      // không để dùng nó gửi nội dung tùy ý tới hộp thư của người khác từ domain của website.
      recipientName: null,
      ipAddress: client.ipAddress,
    });
    return { kind: 'CODE_SENT', issued };
  }

  /** Gửi (lại) mã. Chỉ gửi email thật khi email có tài khoản phù hợp với mục đích; phản hồi luôn giống nhau. */
  async sendOtp(purpose: PublicEmailOtpPurpose, email: string, client: ClientContext): Promise<OtpIssued> {
    const normalizedEmail = normalizeEmail(email);
    const user = purpose === 'REGISTER' ? await this.registrantFor(normalizedEmail) : await this.users.findByNormalizedEmail(normalizedEmail);
    const eligible = user !== null && (purpose === 'REGISTER' ? isPendingUnverified(user) : canUseEmailCode(user));

    const issued = await this.otp.issueEmail({
      purpose,
      email: normalizedEmail,
      userId: eligible ? user.id : null,
      recipientName: eligible && purpose !== 'REGISTER' ? user.displayName : null,
      ipAddress: client.ipAddress,
    });
    if (eligible) await this.audit.record({ type: 'OTP_REQUESTED', userId: user.id, reason: `EMAIL_${purpose}`, ...client });
    return issued;
  }

  /**
   * Bước 2 đăng ký: mã đúng + mật khẩu đúng là mật khẩu đang chờ → xác minh email, kích hoạt và đăng nhập.
   * Cần cả hai: người khác đăng ký đè (đổi mật khẩu) không chiếm được tài khoản khi chủ email nhập mã.
   */
  async verifyRegistration(email: string, code: string, password: string, client: ClientContext): Promise<IssuedTokens> {
    const normalizedEmail = normalizeEmail(email);
    // Mã được kiểm tra trước để mọi lần đoán đều tính vào giới hạn 5 lượt của mã.
    const userId = await this.verifyCode('REGISTER', normalizedEmail, code, client);
    const pending = await this.users.findById(userId);
    // Tài khoản chờ chưa giữ email (email đang nằm chưa xác minh ở tài khoản khác): mã vừa nhập chứng minh người đăng ký
    // sở hữu email, nên email được chuyển sang khi kích hoạt (cùng transaction).
    const claim = pending?.normalizedEmail === null ? { email: email.trim(), normalizedEmail } : undefined;
    const passwordHash =
      pending && isPendingUnverified(pending) && (claim || pending.normalizedEmail === normalizedEmail) ? pending.passwordHash : null;
    const passwordMatches = passwordHash
      ? await this.hasher.verify(passwordHash, password)
      : (await this.hasher.verifyAgainstDummy(password), false);
    if (!passwordMatches || !passwordHash || !(await this.users.activatePendingEmailMember(userId, this.clock.now(), passwordHash, claim))) {
      await this.audit.record({ type: 'OTP_VERIFICATION_FAILED', userId, reason: 'REGISTER_PASSWORD_MISMATCH', ...client });
      // Trong lúc chờ, email đã được xác minh ở tài khoản khác: báo trùng thay vì "sai mật khẩu".
      if (passwordMatches && claim && (await this.users.findByNormalizedEmail(normalizedEmail))?.emailVerifiedAt) {
        throw this.takenError(['email']);
      }
      throw new AuthError('AUTH_INVALID_CREDENTIALS');
    }
    await this.audit.record({ type: 'EMAIL_VERIFIED', userId, ...client });
    const user = await this.requireEmailUser(userId, normalizedEmail);
    const tokens = await this.login.startSession(user, client, true);
    await this.notifier.welcome(user);
    return tokens;
  }

  /** Đăng nhập bằng mã email; vẫn dùng được khi đăng nhập bằng mật khẩu đang bị khóa tạm. */
  async loginWithOtp(input: EmailOtpLogin, client: ClientContext): Promise<IssuedTokens> {
    const normalizedEmail = normalizeEmail(input.email);
    const userId = await this.verifyCode('LOGIN', normalizedEmail, input.code, client);
    return this.login.startSession(await this.requireEmailUser(userId, normalizedEmail), client, input.remember);
  }

  /** Đặt lại mật khẩu bằng mã email: lưu hash mới, thu hồi mọi phiên, gửi email báo đã đổi; không tự đăng nhập. */
  async resetPassword(email: string, code: string, newPassword: string, client: ClientContext): Promise<void> {
    const normalizedEmail = normalizeEmail(email);
    const userId = await this.verifyCode('RESET_PASSWORD', normalizedEmail, code, client);
    const user = await this.requireEmailUser(userId, normalizedEmail);
    await this.users.updatePassword(userId, await this.hasher.hash(newPassword));
    await this.sessionRecords.revokeAllForUser(userId, 'PASSWORD_RESET', this.clock.now());
    await this.audit.record({ type: 'PASSWORD_RESET_COMPLETED', userId, ...client });
    await this.notifier.passwordChanged(user);
  }

  private async verifyCode(purpose: PublicEmailOtpPurpose, normalizedEmail: string, code: string, client: ClientContext): Promise<string> {
    try {
      return await this.otp.verifyEmail(purpose, normalizedEmail, code);
    } catch (error) {
      await this.audit.record({ type: 'OTP_VERIFICATION_FAILED', reason: `EMAIL_${purpose}`, ...client });
      throw error;
    }
  }

  /** Tài khoản của mã phải còn hoạt động, đúng email nhận mã và email đã xác minh. */
  private async requireEmailUser(userId: string, normalizedEmail: string): Promise<UserAccount> {
    const user = await this.users.findById(userId);
    if (!user || user.status !== 'ACTIVE') throw new AuthError('AUTH_ACCOUNT_DISABLED');
    if (!canUseEmailCode(user) || user.normalizedEmail !== normalizedEmail) throw new AuthError('OTP_INVALID');
    return user;
  }

  /**
   * Tài khoản chờ của người đăng ký email này: tài khoản chờ đang giữ email, hoặc tài khoản chờ chưa có email đã nhận
   * mã REGISTER gần nhất cho email (trường hợp email còn nằm chưa xác minh ở tài khoản khác).
   */
  private async registrantFor(normalizedEmail: string): Promise<UserAccount | null> {
    const holder = await this.users.findByNormalizedEmail(normalizedEmail);
    if (holder && isPendingUnverified(holder)) return holder;
    const recipientId = await this.otp.latestEmailRecipient('REGISTER', normalizedEmail);
    const recipient = recipientId ? await this.users.findById(recipientId) : null;
    return recipient && isPendingUnverified(recipient) && recipient.normalizedEmail === null ? recipient : null;
  }

  /** Ghi đè / tạo thất bại vì request khác vừa chiếm email hoặc số: tra lại để báo đúng trường. */
  private async conflict(normalizedEmail: string, normalizedPhone: string): Promise<AuthError> {
    const [byEmail, byPhone] = await Promise.all([
      this.users.findByNormalizedEmail(normalizedEmail),
      this.users.findByNormalizedPhone(normalizedPhone),
    ]);
    const taken: TakenField[] = [];
    if (byEmail) taken.push('email');
    if (byPhone) taken.push('phone');
    return this.takenError(taken.length > 0 ? taken : ['email']);
  }

  private takenError(fields: TakenField[]): AuthError {
    return new AuthError('AUTH_ACCOUNT_EXISTS', fields.map((field) => `field=${field}`));
  }
}
