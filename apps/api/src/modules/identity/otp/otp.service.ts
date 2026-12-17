import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG } from '../../../config/app-config.token.js';
import type { AppConfig } from '../../../config/env.js';
import { AuthError } from '../shared/auth-error.js';
import { addMinutes, Clock } from '../shared/clock.js';
import { type AuthSms, SmsSender } from '../shared/sms-sender.js';
import { OtpChallengesRepository, type OtpPurpose } from './otp-challenges.repository.js';

const CODE_LENGTH = 6;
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

/** Trả cho client sau khi yêu cầu mã (giống nhau dù số có tài khoản hay không). */
export interface OtpIssued {
  resendAfterSeconds: number;
  expiresInSeconds: number;
}

/**
 * Tạo và kiểm tra mã OTP 6 chữ số qua SMS.
 * - Chỉ lưu HMAC-SHA256 của mã (khóa bí mật phía server), nên lộ database không đoán ngược được mã.
 * - Mỗi số: tối đa 1 mã / `resendCooldownSeconds` và `maxPerHour` mã / giờ; nhập sai `maxAttempts` lần thì mã bị hủy.
 * - Khi số không có tài khoản phù hợp vẫn tạo "mã giả" (không gửi SMS) để thời gian chờ, giới hạn và phản hồi
 *   giống hệt: kẻ tấn công không dò được số nào đã đăng ký.
 */
@Injectable()
export class OtpService {
  private readonly hmacKey: Buffer;

  constructor(
    @Inject(OtpChallengesRepository) private readonly challenges: OtpChallengesRepository,
    @Inject(SmsSender) private readonly sms: SmsSender,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {
    // Khóa riêng cho OTP, dẫn xuất từ secret của server (không dùng trực tiếp khóa ký JWT).
    this.hmacKey = createHmac('sha256', config.auth.jwt.secret).update('otp-code-hmac:v1').digest();
  }

  async issue(request: OtpIssueRequest): Promise<OtpIssued> {
    // Fail closed và giống nhau cho mọi số: không có nhà cung cấp SMS thì không nhận yêu cầu nào.
    if (this.config.sms.provider === 'none') throw new AuthError('OTP_DELIVERY_UNAVAILABLE');

    const now = this.clock.now();
    const { resendCooldownSeconds, maxPerHour, ttlMinutes } = this.config.auth.otp;

    const recent = await this.challenges.createdSince(request.phone, new Date(now.getTime() - ONE_HOUR_MS));
    const latest = recent[0];
    if (latest) {
      const waitSeconds = Math.ceil(resendCooldownSeconds - (now.getTime() - latest.getTime()) / 1000);
      if (waitSeconds > 0) throw new AuthError('OTP_RESEND_TOO_SOON', [`retryAfterSeconds=${waitSeconds}`]);
    }
    if (recent.length >= maxPerHour) throw new AuthError('OTP_RATE_LIMITED');

    const code = this.generateCode();
    const message: AuthSms | null =
      request.deliver === 'OTP'
        ? { type: 'OTP', to: request.phone, code, purpose: request.purpose }
        : request.deliver === 'ACCOUNT_ALREADY_EXISTS'
          ? { type: 'ACCOUNT_ALREADY_EXISTS', to: request.phone }
          : null;

    await this.challenges.create({
      purpose: request.purpose,
      phone: request.phone,
      // Mã chỉ xác nhận được tài khoản khi đúng là mã đã gửi cho tài khoản đó.
      userId: request.deliver === 'OTP' ? request.userId : null,
      codeHash: this.hash(request.phone, request.purpose, code),
      expiresAt: addMinutes(now, ttlMinutes),
      ipAddress: request.ipAddress,
      now,
    });
    if (message) await this.sms.send(message);

    return { resendAfterSeconds: resendCooldownSeconds, expiresInSeconds: ttlMinutes * 60 };
  }

  /**
   * Kiểm tra mã; đúng thì đánh dấu đã dùng và trả userId của tài khoản được xác nhận.
   * Mọi trường hợp sai (không có mã, hết hạn, sai mã, mã giả) đều là `OTP_INVALID`.
   */
  async verify(purpose: OtpPurpose, phone: string, code: string): Promise<string> {
    const now = this.clock.now();
    const challenge = await this.challenges.findActive(phone, purpose, now);
    if (!challenge) throw new AuthError('OTP_INVALID');

    // Giữ lượt trước khi so mã: request song song không thể thử quá maxAttempts mã cho một lần gửi.
    const { maxAttempts } = this.config.auth.otp;
    if (!(await this.challenges.claimAttempt(challenge.id, maxAttempts, now))) throw new AuthError('OTP_INVALID');

    if (!this.matches(challenge.codeHash, this.hash(phone, purpose, code))) {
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

  private hash(phone: string, purpose: OtpPurpose, code: string): string {
    return createHmac('sha256', this.hmacKey).update(`${purpose}:${phone}:${code}`).digest('hex');
  }

  private matches(expectedHex: string, actualHex: string): boolean {
    const expected = Buffer.from(expectedHex, 'hex');
    const actual = Buffer.from(actualHex, 'hex');
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }
}
