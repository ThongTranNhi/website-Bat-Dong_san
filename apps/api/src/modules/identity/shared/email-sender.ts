import { Injectable, Logger } from '@nestjs/common';
import { maskEmail } from '../users/normalize-email.js';

/** Mục đích của mã OTP gửi qua email. */
export type OtpEmailPurpose = 'REGISTER' | 'LOGIN' | 'RESET_PASSWORD' | 'VERIFY_EMAIL';

/**
 * Email của Identity. `code` / `token` là giá trị rõ: chỉ adapter gửi thật được dùng, không bao giờ ghi log
 * (trừ adapter `LoggingEmailSender` chỉ dành cho development).
 * `recipientName` chỉ dùng để chào; không email nào chứa mật khẩu, CCCD hay dữ liệu nhạy cảm khác.
 */
export type AuthEmail =
  | {
      type: 'OTP';
      to: string;
      code: string;
      purpose: OtpEmailPurpose;
      expiresInMinutes: number;
      recipientName: string | null;
    }
  | { type: 'PASSWORD_CHANGED'; to: string; recipientName: string | null; changedAt: Date }
  | { type: 'WELCOME'; to: string; recipientName: string | null }
  /** Gửi tới email CŨ (đã xác minh) khi email tài khoản bị đổi hoặc gỡ. */
  | { type: 'EMAIL_CHANGED'; to: string; recipientName: string | null; changedAt: Date }
  /**
   * Luồng cũ (`/auth/register`, `/auth/forgot-password`, `/auth/resend-verification`): không còn gửi thật vì chưa có
   * trang nhận liên kết, và vì gửi "đã có tài khoản" cho bất kỳ ai gọi API dễ bị lạm dụng để spam / đốt hạn mức.
   */
  | { type: 'EMAIL_VERIFICATION'; to: string; token: string }
  | { type: 'PASSWORD_RESET'; to: string; token: string }
  | { type: 'ACCOUNT_ALREADY_EXISTS'; to: string };

/** Kết quả gửi: `SENT` = nhà cung cấp đã nhận email (tính vào hạn mức); `SKIPPED` = không gửi thật. */
export type EmailSendResult = { status: 'SENT'; providerMessageId: string | null } | { status: 'SKIPPED' };

const DELIVERABLE_TYPES = new Set<AuthEmail['type']>(['OTP', 'PASSWORD_CHANGED', 'WELCOME', 'EMAIL_CHANGED']);

/** Loại email được gửi thật. Loại khác (luồng liên kết cũ) bị bỏ qua và không tính vào hạn mức. */
export function isDeliverableEmail(email: AuthEmail): boolean {
  return DELIVERABLE_TYPES.has(email.type);
}

/** Tên loại email dùng cho thống kê hạn mức và log, ví dụ OTP_REGISTER, PASSWORD_CHANGED. Không chứa dữ liệu cá nhân. */
export function emailKind(email: AuthEmail): string {
  return email.type === 'OTP' ? `OTP_${email.purpose}` : email.type;
}

/**
 * Port gửi email. Lỗi gửi được ném ra dưới dạng `AuthError` (EMAIL_DELIVERY_FAILED, EMAIL_QUOTA_EXCEEDED)
 * để người gọi quyết định: email OTP phải báo lỗi, email thông báo thì chỉ ghi log.
 */
export abstract class EmailSender {
  abstract send(email: AuthEmail): Promise<EmailSendResult>;
}

/** EMAIL_PROVIDER=none: không gửi gì, chỉ ghi loại email (không ghi địa chỉ, mã hay token). */
@Injectable()
export class NoopEmailSender extends EmailSender {
  private readonly logger = new Logger(NoopEmailSender.name);

  async send(email: AuthEmail): Promise<EmailSendResult> {
    this.logger.log(`Email not sent (no provider configured): ${emailKind(email)}`);
    return { status: 'SKIPPED' };
  }
}

/**
 * Chỉ dùng khi phát triển (EMAIL_PROVIDER=log, bị cấm ở production): ghi mã OTP ra log để lập trình viên
 * thử luồng đăng ký / đăng nhập mà không cần nhà cung cấp email. Địa chỉ email được che.
 */
@Injectable()
export class LoggingEmailSender extends EmailSender {
  private readonly logger = new Logger('DevEmail');

  async send(email: AuthEmail): Promise<EmailSendResult> {
    const detail = email.type === 'OTP' ? `${email.purpose} OTP ${email.code}` : email.type;
    this.logger.warn(`[DEV ONLY – không gửi email thật] ${maskEmail(email.to)}: ${detail}`);
    return { status: 'SKIPPED' };
  }
}
