import { Injectable, Logger } from '@nestjs/common';
import { AuthError } from './auth-error.js';
import type { OtpPurpose } from '../otp/otp-challenges.repository.js';
import { maskPhone } from '../users/normalize-phone.js';

/** Tin nhắn SMS của Identity. `code` là mã OTP rõ: chỉ adapter gửi thật được dùng, không ghi log ở production. */
export type AuthSms =
  | { type: 'OTP'; to: string; code: string; purpose: OtpPurpose }
  | { type: 'ACCOUNT_ALREADY_EXISTS'; to: string };

/** Port gửi SMS. Nhà cung cấp thật (eSMS, SpeedSMS, Twilio, ...) được chọn sau và chỉ cần cài adapter này. */
export abstract class SmsSender {
  abstract send(message: AuthSms): Promise<void>;
}

/**
 * Chỉ dùng khi phát triển (SMS_PROVIDER=log, bị cấm ở production): ghi mã OTP ra log của server để
 * lập trình viên đăng nhập thử. Số điện thoại được che.
 */
@Injectable()
export class LoggingSmsSender extends SmsSender {
  private readonly logger = new Logger('DevSms');

  async send(message: AuthSms): Promise<void> {
    const detail = message.type === 'OTP' ? `${message.purpose} OTP ${message.code}` : message.type;
    this.logger.warn(`[DEV ONLY – không gửi SMS thật] ${maskPhone(message.to)}: ${detail}`);
  }
}

/** Chưa cấu hình nhà cung cấp SMS: từ chối gửi (fail closed), không âm thầm bỏ qua. */
@Injectable()
export class UnavailableSmsSender extends SmsSender {
  async send(): Promise<void> {
    throw new AuthError('OTP_DELIVERY_UNAVAILABLE');
  }
}
