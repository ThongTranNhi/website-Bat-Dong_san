import { Injectable, Logger } from '@nestjs/common';

export type SecurityEventType =
  | 'USER_REGISTERED'
  | 'LOGIN_SUCCEEDED'
  | 'LOGIN_FAILED'
  | 'REFRESH_TOKEN_REUSED'
  | 'LOGOUT'
  | 'LOGOUT_ALL'
  | 'EMAIL_VERIFIED'
  | 'PASSWORD_RESET_REQUESTED'
  | 'PASSWORD_RESET_COMPLETED'
  | 'SESSION_REVOKED'
  | 'OTP_REQUESTED'
  | 'OTP_VERIFICATION_FAILED'
  | 'PHONE_VERIFIED'
  | 'LOGIN_LOCKED'
  | 'PASSWORD_CHANGED'
  | 'PHONE_CHANGED'
  | 'PROFILE_UPDATED'
  | 'ACCOUNT_DELETION_REQUESTED'
  /** Business Demo: hoàn thành một bước xác minh MINH HỌA (reason EMAIL | IDENTITY). */
  | 'DEMO_VERIFICATION_COMPLETED'
  /** Quản trị khóa tài khoản (userId = tài khoản bị khóa, reason = mã lý do; actorId = người thao tác). */
  | 'ACCOUNT_SUSPENDED'
  | 'ACCOUNT_REACTIVATED';

/**
 * Sự kiện bảo mật. Kiểu dữ liệu cố ý không có chỗ cho password, token, hash, header hay cookie.
 * `reason` là mã ngắn (ví dụ "WRONG_PASSWORD"), không phải nội dung tự do.
 */
export interface SecurityEvent {
  type: SecurityEventType;
  userId?: string;
  sessionId?: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  reason?: string;
  /** Nhân viên thực hiện thao tác quản trị (khác userId). */
  actorId?: string;
}

/** Port ghi audit. Sẽ chuyển sang module platform/audit-logs khi module đó được xây dựng. */
export abstract class SecurityAuditLog {
  abstract record(event: SecurityEvent): Promise<void>;
}

/** Bản tối thiểu: ghi một dòng JSON có cấu trúc qua logger. Lỗi ghi audit không làm hỏng request. */
@Injectable()
export class LoggerSecurityAuditLog extends SecurityAuditLog {
  private readonly logger = new Logger('SecurityAudit');

  async record(event: SecurityEvent): Promise<void> {
    try {
      this.logger.log(JSON.stringify({ ...event, at: new Date().toISOString() }));
    } catch {
      // Bỏ qua: không để lỗi audit chặn luồng xác thực.
    }
  }
}
