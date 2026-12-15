import { HttpException, HttpStatus } from '@nestjs/common';

export const AUTH_ERROR_CODES = {
  AUTH_UNAUTHENTICATED: HttpStatus.UNAUTHORIZED,
  AUTH_INVALID_CREDENTIALS: HttpStatus.UNAUTHORIZED,
  AUTH_EMAIL_NOT_VERIFIED: HttpStatus.FORBIDDEN,
  AUTH_PHONE_NOT_VERIFIED: HttpStatus.FORBIDDEN,
  AUTH_ACCOUNT_DISABLED: HttpStatus.FORBIDDEN,
  AUTH_TOKEN_INVALID: HttpStatus.UNAUTHORIZED,
  AUTH_TOKEN_EXPIRED: HttpStatus.UNAUTHORIZED,
  AUTH_SESSION_REVOKED: HttpStatus.UNAUTHORIZED,
  AUTH_FORBIDDEN: HttpStatus.FORBIDDEN,
  AUTH_SESSION_NOT_FOUND: HttpStatus.NOT_FOUND,
  AUTH_CURRENT_PASSWORD_INVALID: HttpStatus.BAD_REQUEST,
  OTP_INVALID: HttpStatus.BAD_REQUEST,
  OTP_RESEND_TOO_SOON: HttpStatus.TOO_MANY_REQUESTS,
  OTP_RATE_LIMITED: HttpStatus.TOO_MANY_REQUESTS,
  OTP_DELIVERY_UNAVAILABLE: HttpStatus.SERVICE_UNAVAILABLE,
  PROFILE_EMAIL_TAKEN: HttpStatus.CONFLICT,
  PROFILE_EMAIL_REQUIRED: HttpStatus.BAD_REQUEST,
} as const;

export type AuthErrorCode = keyof typeof AUTH_ERROR_CODES;

/**
 * Thông điệp công khai: chung chung, không tiết lộ email / số điện thoại có tồn tại hay chi tiết nội bộ.
 * Frontend hiển thị câu tiếng Việt theo `code`.
 */
const PUBLIC_MESSAGES: Record<AuthErrorCode, string> = {
  AUTH_UNAUTHENTICATED: 'Authentication is required',
  AUTH_INVALID_CREDENTIALS: 'Invalid login credentials',
  AUTH_EMAIL_NOT_VERIFIED: 'Email address has not been verified',
  AUTH_PHONE_NOT_VERIFIED: 'Phone number has not been verified',
  AUTH_ACCOUNT_DISABLED: 'Account is not allowed to sign in',
  AUTH_TOKEN_INVALID: 'Token is invalid',
  AUTH_TOKEN_EXPIRED: 'Token has expired',
  AUTH_SESSION_REVOKED: 'Session is no longer valid',
  AUTH_FORBIDDEN: 'You do not have permission to perform this action',
  AUTH_SESSION_NOT_FOUND: 'Session not found',
  AUTH_CURRENT_PASSWORD_INVALID: 'Current password is incorrect',
  OTP_INVALID: 'The code is invalid or has expired',
  OTP_RESEND_TOO_SOON: 'Please wait before requesting another code',
  OTP_RATE_LIMITED: 'Too many codes requested for this phone number, try again later',
  OTP_DELIVERY_UNAVAILABLE: 'SMS delivery is not available',
  PROFILE_EMAIL_TAKEN: 'This email address cannot be used',
  PROFILE_EMAIL_REQUIRED: 'An account without a phone number must keep an email address',
};

/** Lỗi xác thực/phân quyền có mã ổn định để frontend xử lý. `details` chỉ chứa chuỗi an toàn (ví dụ "retryAfterSeconds=42"). */
export class AuthError extends HttpException {
  constructor(
    readonly code: AuthErrorCode,
    details?: string[],
  ) {
    const status = AUTH_ERROR_CODES[code];
    super({ code, message: PUBLIC_MESSAGES[code], ...(details ? { details } : {}) }, status);
  }
}
