import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable, Logger, type BeforeApplicationShutdown } from '@nestjs/common';
import { APP_CONFIG } from '../../../config/app-config.token.js';
import type { AppConfig } from '../../../config/env.js';
import { emailDeliveryEnabled } from '../email/email-provider.js';
import { EmailQuota } from '../email/email-quota.js';
import { AuthError } from '../shared/auth-error.js';
import { addMinutes, Clock } from '../shared/clock.js';
import { EmailSender, type OtpEmailPurpose } from '../shared/email-sender.js';
import { type AuthSms, SmsSender } from '../shared/sms-sender.js';
import { OtpChallengesRepository, type OtpPurpose, type OtpTarget } from './otp-challenges.repository.js';

const CODE_LENGTH = 6;

/**
 * Địa chỉ loopback: khi phát triển, request đi qua Next.js rewrite cùng máy nên mọi người dùng chung một "IP".
 * CHỈ ngoài production mới bỏ giới hạn theo IP cho địa chỉ này (để không thành giới hạn chung khi chạy thử);
 * production luôn áp giới hạn theo IP và cần TRUST_PROXY=true sau Nginx để có IP thật của khách.
 */
function isLoopback(ip: string): boolean {
  return ip === '::1' || ip.startsWith('127.') || ip.startsWith('::ffff:127.');
}
const ONE_HOUR_MS = 3_600_000;

export interface OtpIssueRequest {
  purpose: OtpPurpose;
  /** Số E.164. */
  phone: string;
  /** Tài khoản được mã này xác nhận; `null` = không có tài khoản phù hợp (mã giả, không gửi SMS). */
  userId: string | null;
  /** Tin nhắn cần gửi: `'OTP'` gửi mã vừa tạo, `'ACCOUNT_ALREADY_EXISTS'` báo số đã đăng ký, `null` không gửi gì. */
  deliver: 'OTP' | 'ACCOUNT_ALREADY_EXISTS' | null;
  ipAddress: string | null;
}

export interface EmailOtpIssueRequest {
  purpose: OtpEmailPurpose;
  /** Email đã chuẩn hóa (normalizeEmail). */
  email: string;
  /** Tài khoản được mã này xác nhận; `null` = mã giả: không gửi email, phản hồi vẫn y hệt. */
  userId: string | null;
  /** Tên để chào trong email (không bắt buộc). */
  recipientName: string | null;
  ipAddress: string | null;
  /**
   * Gửi nền (phản hồi trước khi gửi, lỗi chỉ ghi log) cho yêu cầu mà kết quả có thể lộ email có tài khoản hay không,
   * như đổi sang một email bất kỳ. LOGIN / RESET_PASSWORD luôn gửi nền.
   */
  conceal?: boolean;
}

/** Trả cho client sau khi yêu cầu mã (giống nhau dù số / email có tài khoản hay không). */
export interface OtpIssued {
  resendAfterSeconds: number;
  expiresInSeconds: number;
}

/**
 * Tạo và kiểm tra mã OTP 6 chữ số, gửi qua SMS hoặc email.
 * - Chỉ lưu HMAC-SHA256 của mã (khóa bí mật phía server), nên lộ database không đoán ngược được mã.
 * - Mỗi đích (số / email): tối đa 1 mã / `resendCooldownSeconds` và `maxPerHour` mã / giờ; mỗi tài khoản
 *   `maxPerUserPerHour` mã / giờ; mỗi IP `maxPerIpPerHour` mã / giờ. Nhập sai `maxAttempts` lần thì mã bị hủy.
 * - Mã mới vô hiệu mã cũ cùng đích + mục đích; mã chỉ dùng được một lần và chỉ cho đúng mục đích đã tạo.
 * - Khi đích không có tài khoản phù hợp vẫn tạo "mã giả" (không gửi) để thời gian chờ, giới hạn và phản hồi
 *   giống hệt: kẻ tấn công không dò được số / email nào đã đăng ký.
 */
@Injectable()
export class OtpService implements BeforeApplicationShutdown {
  private readonly hmacKey: Buffer;
  private readonly logger = new Logger(OtpService.name);
  /** Các lượt gửi email nền đang chạy (để test / tắt máy chờ xong). */
  private readonly inflight = new Set<Promise<void>>();

  constructor(
    @Inject(OtpChallengesRepository) private readonly challenges: OtpChallengesRepository,
    @Inject(SmsSender) private readonly sms: SmsSender,
    @Inject(EmailSender) private readonly email: EmailSender,
    @Inject(EmailQuota) private readonly emailQuota: EmailQuota,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {
    // Khóa riêng cho OTP, dẫn xuất từ secret của server (không dùng trực tiếp khóa ký JWT).
    this.hmacKey = createHmac('sha256', config.auth.jwt.secret).update('otp-code-hmac:v1').digest();
  }

  /** Gửi mã qua SMS (giữ nguyên hành vi trước đây). */
  async issue(request: OtpIssueRequest): Promise<OtpIssued> {
    // Fail closed và giống nhau cho mọi số: không có nhà cung cấp SMS thì không nhận yêu cầu nào.
    if (this.config.sms.provider === 'none') throw new AuthError('OTP_DELIVERY_UNAVAILABLE');

    const target: OtpTarget = { channel: 'SMS', phone: request.phone };
    return this.issueTo(target, request.purpose, request.deliver === 'OTP' ? request.userId : null, request.ipAddress, false, (code) => {
      const message: AuthSms | null =
        request.deliver === 'OTP'
          ? { type: 'OTP', to: request.phone, code, purpose: request.purpose }
          : request.deliver === 'ACCOUNT_ALREADY_EXISTS'
            ? { type: 'ACCOUNT_ALREADY_EXISTS', to: request.phone }
            : null;
      return message ? this.sms.send(message) : null;
    });
  }

  /**
   * Gửi mã qua email. Chưa cấu hình nhà cung cấp hoặc đã hết hạn mức gửi thì từ chối mọi yêu cầu như nhau
   * (kể cả mã giả), để lỗi không tiết lộ email có tài khoản hay không. Gửi lỗi thì mã mới bị vô hiệu (mã cũ vẫn dùng được); gửi lại được sau thời gian chờ.
   */
  async issueEmail(request: EmailOtpIssueRequest): Promise<OtpIssued> {
    await this.assertEmailAvailable();

    const target: OtpTarget = { channel: 'EMAIL', email: request.email };
    const { ttlMinutes, backgroundEmailForAnonymous } = this.config.auth.otp;
    // Gọi được với email bất kỳ (người lạ đăng nhập / quên mật khẩu, thành viên đổi sang email khác): gửi nền để thời
    // gian và lỗi nhà cung cấp không lộ email có tài khoản (hoặc đã thuộc tài khoản khác) hay không.
    const background =
      backgroundEmailForAnonymous && (request.purpose === 'LOGIN' || request.purpose === 'RESET_PASSWORD' || request.conceal === true);
    return this.issueTo(target, request.purpose, request.userId, request.ipAddress, background, (code) =>
      request.userId
        ? this.email.send({
            type: 'OTP',
            to: request.email,
            code,
            purpose: request.purpose,
            expiresInMinutes: ttlMinutes,
            recipientName: request.recipientName,
          })
        : null,
    );
  }

  /** Ném lỗi nếu hiện không gửi được email OTP (chưa cấu hình nhà cung cấp, hoặc hết hạn mức ngày / tháng). */
  async assertEmailAvailable(): Promise<void> {
    if (!emailDeliveryEnabled(this.config)) throw new AuthError('EMAIL_DELIVERY_UNAVAILABLE');
    await this.emailQuota.assertAvailable();
  }

  /**
   * Kiểm tra mã SMS; đúng thì đánh dấu đã dùng và trả userId của tài khoản được xác nhận.
   * Mọi trường hợp sai (không có mã, hết hạn, sai mã, mã giả) đều là `OTP_INVALID`.
   */
  async verify(purpose: OtpPurpose, phone: string, code: string, forUserId?: string): Promise<string> {
    return this.verifyTarget({ channel: 'SMS', phone }, purpose, code, forUserId);
  }

  /** Tài khoản nhận mã `purpose` gần nhất tới email này trong 24 giờ qua (để gửi lại mã cho đúng tài khoản chờ). */
  async latestEmailRecipient(purpose: OtpEmailPurpose, email: string): Promise<string | null> {
    const since = new Date(this.clock.now().getTime() - 24 * ONE_HOUR_MS);
    return this.challenges.latestUserIdFor({ channel: 'EMAIL', email }, purpose, since);
  }

  /** Như `verify`, cho mã gửi tới email (đã chuẩn hóa). */
  async verifyEmail(purpose: OtpEmailPurpose, email: string, code: string, forUserId?: string): Promise<string> {
    return this.verifyTarget({ channel: 'EMAIL', email }, purpose, code, forUserId);
  }

  /**
   * Tắt API (SIGTERM): chờ các email đang gửi nền xong, không bỏ dở mã người dùng vừa yêu cầu. Chạy trước khi Prisma
   * đóng kết nối (`onApplicationShutdown`), để vẫn ghi được trạng thái mã sau khi gửi.
   */
  async beforeApplicationShutdown(): Promise<void> {
    await this.whenIdle();
  }

  /** Chờ mọi lượt gửi email nền hiện tại xong (test, tắt máy). */
  async whenIdle(): Promise<void> {
    while (this.inflight.size > 0) await Promise.allSettled(this.inflight);
  }

  private async issueTo(
    target: OtpTarget,
    purpose: OtpPurpose,
    userId: string | null,
    ipAddress: string | null,
    background: boolean,
    deliver: (code: string) => Promise<unknown> | null,
  ): Promise<OtpIssued> {
    const now = this.clock.now();
    const hourAgo = new Date(now.getTime() - ONE_HOUR_MS);
    const { resendCooldownSeconds, maxPerHour, maxPerUserPerHour, maxPerIpPerHour, ttlMinutes } = this.config.auth.otp;

    const recent = await this.challenges.createdSince(target, hourAgo);
    const latest = recent[0];
    if (latest) {
      const waitSeconds = Math.ceil(resendCooldownSeconds - (now.getTime() - latest.getTime()) / 1000);
      if (waitSeconds > 0) throw new AuthError('OTP_RESEND_TOO_SOON', [`retryAfterSeconds=${waitSeconds}`]);
    }
    if (recent.length >= maxPerHour) throw new AuthError('OTP_RATE_LIMITED');
    const ipExempt = this.config.nodeEnv !== 'production' && ipAddress !== null && isLoopback(ipAddress);
    if (ipAddress && !ipExempt && (await this.challenges.countForIpSince(ipAddress, hourAgo)) >= maxPerIpPerHour) {
      throw new AuthError('OTP_RATE_LIMITED');
    }
    if (userId && (await this.challenges.countForUserSince(userId, hourAgo)) >= maxPerUserPerHour) {
      throw new AuthError('OTP_RATE_LIMITED');
    }

    const code = this.generateCode();
    const challenge = {
      purpose,
      target,
      // Mã chỉ xác nhận được tài khoản khi đúng là mã đã gửi cho tài khoản đó.
      userId,
      codeHash: this.hash(target, purpose, code),
      expiresAt: addMinutes(now, ttlMinutes),
      ipAddress,
      now,
    };
    // Kiểm tra thời gian chờ ở trên chỉ để báo số giây còn lại; chặn thật nằm ở đây (nguyên tử theo đích).
    const id = await this.challenges.create(challenge, new Date(now.getTime() - resendCooldownSeconds * 1000));
    if (id === null) throw new AuthError('OTP_RESEND_TOO_SOON', [`retryAfterSeconds=${resendCooldownSeconds}`]);
    const issued = { resendAfterSeconds: resendCooldownSeconds, expiresInSeconds: ttlMinutes * 60 };
    // Gửi được: vô hiệu mã cũ. Gửi lỗi: mã cũ (nếu có) vẫn dùng được; mã lỗi vẫn tính vào giới hạn để không gọi
    // nhà cung cấp liên tục.
    const settle = async (): Promise<void> => {
      try {
        await deliver(code);
      } catch (error) {
        await this.challenges.invalidate(id, now);
        throw error;
      }
      await this.challenges.supersede(id, challenge);
    };
    if (!background) {
      await settle();
      return issued;
    }
    const task = settle()
      .catch((error: unknown) => {
        const reason = error instanceof AuthError ? error.code : error instanceof Error ? error.name : 'unknown';
        this.logger.warn(`Không gửi được mã ${purpose} qua email (${reason}); người dùng có thể gửi lại sau thời gian chờ`);
      })
      .finally(() => this.inflight.delete(task));
    this.inflight.add(task);
    return issued;
  }

  /**
   * `forUserId` (luồng của người đã đăng nhập): chỉ so với mã gửi cho đúng tài khoản đó. Mã của tài khoản khác không
   * khớp (tính một lượt trên mã của chính tài khoản) và KHÔNG bị tiêu thụ, để người khác không đốt được mã của chủ tài
   * khoản; mã người khác yêu cầu tới cùng địa chỉ cũng không che mất mã của chủ.
   */
  private async verifyTarget(target: OtpTarget, purpose: OtpPurpose, code: string, forUserId?: string): Promise<string> {
    const now = this.clock.now();
    const challenge = await this.challenges.findActive(target, purpose, now, forUserId);
    if (!challenge) throw new AuthError('OTP_INVALID');

    // Giữ lượt trước khi so mã: request song song không thể thử quá maxAttempts mã cho một lần gửi.
    const { maxAttempts } = this.config.auth.otp;
    if (!(await this.challenges.claimAttempt(challenge.id, maxAttempts, now))) throw new AuthError('OTP_INVALID');

    if (!this.matches(challenge.codeHash, this.hash(target, purpose, code))) {
      await this.challenges.invalidateIfExhausted(challenge.id, maxAttempts, now);
      throw new AuthError('OTP_INVALID');
    }
    if (!challenge.userId || !(await this.challenges.consume(challenge.id, now))) {
      throw new AuthError('OTP_INVALID');
    }
    return challenge.userId;
  }

  private generateCode(): string {
    return randomInt(0, 10 ** CODE_LENGTH)
      .toString()
      .padStart(CODE_LENGTH, '0');
  }

  /** HMAC gắn mã với mục đích và đích: mã của mục đích / đích khác không bao giờ khớp. */
  private hash(target: OtpTarget, purpose: OtpPurpose, code: string): string {
    // Dạng SMS giữ nguyên như trước để mã đã gửi trước khi nâng cấp vẫn kiểm tra được.
    const input = target.channel === 'SMS' ? `${purpose}:${target.phone}:${code}` : `${purpose}:email:${target.email}:${code}`;
    return createHmac('sha256', this.hmacKey).update(input).digest('hex');
  }

  private matches(expectedHex: string, actualHex: string): boolean {
    const expected = Buffer.from(expectedHex, 'hex');
    const actual = Buffer.from(actualHex, 'hex');
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }
}
