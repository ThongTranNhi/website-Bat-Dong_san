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
  EMAIL_DELIVERY_UNAVAILABLE: HttpStatus.SERVICE_UNAVAILABLE,
  EMAIL_DELIVERY_FAILED: HttpStatus.SERVICE_UNAVAILABLE,
  EMAIL_QUOTA_EXCEEDED: HttpStatus.SERVICE_UNAVAILABLE,
  AUTH_ACCOUNT_EXISTS: HttpStatus.CONFLICT,
  PROFILE_EMAIL_NOT_SET: HttpStatus.BAD_REQUEST,
  PROFILE_EMAIL_ALREADY_VERIFIED: HttpStatus.CONFLICT,
  PROFILE_EMAIL_TAKEN: HttpStatus.CONFLICT,
  PROFILE_EMAIL_REQUIRED: HttpStatus.BAD_REQUEST,
  PROFILE_EMAIL_CHANGE_NEEDS_CODE: HttpStatus.BAD_REQUEST,
  DEMO_MODE_DISABLED: HttpStatus.NOT_FOUND,
  DEMO_VERIFICATION_REQUIRED: HttpStatus.FORBIDDEN,
  ADMIN_USER_NOT_FOUND: HttpStatus.NOT_FOUND,
  ADMIN_USER_STATUS_CONFLICT: HttpStatus.CONFLICT,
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
  OTP_RATE_LIMITED: 'Too many codes requested, try again later',
  OTP_DELIVERY_UNAVAILABLE: 'SMS delivery is not available',
  EMAIL_DELIVERY_UNAVAILABLE: 'Email delivery is not available',
  EMAIL_DELIVERY_FAILED: 'The email could not be sent, please try again later',
  EMAIL_QUOTA_EXCEEDED: 'Email sending is temporarily paused, please try again later',
  AUTH_ACCOUNT_EXISTS: 'An account already uses this email address or phone number',
  PROFILE_EMAIL_NOT_SET: 'The account has no email address',
  PROFILE_EMAIL_ALREADY_VERIFIED: 'The email address is already verified',
  PROFILE_EMAIL_TAKEN: 'This email address cannot be used',
  PROFILE_EMAIL_REQUIRED: 'An account without a verified phone number must keep its email address',
  PROFILE_EMAIL_CHANGE_NEEDS_CODE: 'A new email address must be confirmed with a code sent to it',
  DEMO_MODE_DISABLED: 'Not found',
  DEMO_VERIFICATION_REQUIRED: 'Complete the account verification steps before posting listings',
  ADMIN_USER_NOT_FOUND: 'User not found',
  ADMIN_USER_STATUS_CONFLICT: 'The account is not in a state that allows this action',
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
