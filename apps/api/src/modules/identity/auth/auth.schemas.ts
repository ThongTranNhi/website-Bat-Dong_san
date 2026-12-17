import { z } from 'zod';
import { ROLE_CODES } from '../roles/role-codes.js';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '../shared/password-hasher.js';
import { normalizePhone } from '../users/normalize-phone.js';

// Schema request dùng `z.strictObject`: field lạ (ví dụ "role") bị từ chối với 400, chống mass assignment.
// Mật khẩu không bị trim hay biến đổi.

const emailField = z.string().trim().max(254).pipe(z.email());
const newPasswordField = z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH);
/** Token gửi qua email: 43 ký tự base64url; cho phép khoảng rộng hơn để không lộ định dạng. */
const emailTokenField = z.string().min(20).max(256);

export const registerBodySchema = z.strictObject({
  email: emailField,
  password: newPasswordField,
  displayName: z.string().trim().min(1).max(100),
});

export const loginBodySchema = z.strictObject({
  email: emailField,
  // Khi đăng nhập chỉ giới hạn độ dài tối đa, không áp quy tắc tối thiểu.
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
});

export const emailBodySchema = z.strictObject({ email: emailField });

export const tokenBodySchema = z.strictObject({ token: emailTokenField });

export const resetPasswordBodySchema = z.strictObject({
  token: emailTokenField,
  password: newPasswordField,
});

export const sessionIdParamSchema = z.uuid();

// ----- Số điện thoại / OTP -----

const phoneField = z
  .string()
  .trim()
  .max(20)
  .refine((value) => normalizePhone(value) !== null, { message: 'Số di động Việt Nam không hợp lệ' });
const otpCodeField = z.string().regex(/^\d{6}$/, 'Mã gồm 6 chữ số');
const loginPasswordField = z.string().min(1).max(PASSWORD_MAX_LENGTH);
/** Email không bắt buộc: chuỗi rỗng được coi như không nhập. */
const optionalEmailField = z
  .string()
  .trim()
  .max(254)
  .transform((value) => (value === '' ? null : value))
  .pipe(z.email().nullable())
  .nullable()
  .optional();

const passwordsMatch = (body: { password: string; confirmPassword: string }) => body.password === body.confirmPassword;
const MISMATCH = { message: 'Mật khẩu xác nhận không khớp', path: ['confirmPassword'] };

export const phoneRegisterBodySchema = z
  .strictObject({
    fullName: z.string().trim().min(2).max(100),
    phone: phoneField,
    password: newPasswordField,
    confirmPassword: z.string().max(PASSWORD_MAX_LENGTH),
    email: optionalEmailField,
    acceptTerms: z.literal(true, { message: 'Cần đồng ý điều khoản sử dụng' }),
  })
  .refine(passwordsMatch, MISMATCH);

export const OTP_PUBLIC_PURPOSES = ['REGISTER', 'LOGIN', 'RESET_PASSWORD'] as const;

export const phoneOtpRequestBodySchema = z.strictObject({
  phone: phoneField,
  purpose: z.enum(OTP_PUBLIC_PURPOSES),
});

/**
 * Xác minh đăng ký cần cả mã OTP (chứng minh giữ số) và mật khẩu đã đặt khi đăng ký (chứng minh là người đăng ký):
 * người khác đăng ký đè số chưa xác minh không thể khiến chủ số kích hoạt tài khoản bằng mật khẩu của họ.
 */
export const phoneVerifyBodySchema = z.strictObject({ phone: phoneField, code: otpCodeField, password: loginPasswordField });

export const phoneLoginBodySchema = z.strictObject({
  phone: phoneField,
  password: loginPasswordField,
  rememberMe: z.boolean().default(false),
});

export const phoneOtpLoginBodySchema = z.strictObject({
  phone: phoneField,
  code: otpCodeField,
  rememberMe: z.boolean().default(false),
});

export const phoneResetPasswordBodySchema = z
  .strictObject({
    phone: phoneField,
    code: otpCodeField,
    password: newPasswordField,
    confirmPassword: z.string().max(PASSWORD_MAX_LENGTH),
  })
  .refine(passwordsMatch, MISMATCH);

// ----- Hồ sơ của tôi -----

export const updateProfileBodySchema = z
  .strictObject({
    fullName: z.string().trim().min(2).max(100).optional(),
    email: optionalEmailField,
  })
  .refine((body) => body.fullName !== undefined || body.email !== undefined, { message: 'Không có thay đổi' });

export const phoneOnlyBodySchema = z.strictObject({ phone: phoneField });

export const changePasswordBodySchema = z
  .strictObject({
    currentPassword: loginPasswordField,
    password: newPasswordField,
    confirmPassword: z.string().max(PASSWORD_MAX_LENGTH),
  })
  .refine(passwordsMatch, MISMATCH)
  .refine((body) => body.password !== body.currentPassword, {
    message: 'Mật khẩu mới phải khác mật khẩu hiện tại',
    path: ['password'],
  });

// ----- Response (dùng cho tài liệu Swagger) -----

export const accessTokenResponseSchema = z.object({
  accessToken: z.string().describe('JWT, gửi trong header Authorization: Bearer <token>'),
  tokenType: z.literal('Bearer'),
  expiresIn: z.number().int().describe('Số giây còn hiệu lực'),
});

export const acceptedResponseSchema = z.object({ message: z.string() });

export const otpIssuedResponseSchema = z.object({
  message: z.string(),
  resendAfterSeconds: z.number().int().describe('Thời gian chờ trước khi được gửi lại mã'),
  expiresInSeconds: z.number().int().describe('Thời gian hiệu lực của mã'),
});

export const currentUserResponseSchema = z.object({
  id: z.uuid(),
  email: z.string().nullable(),
  phone: z.string().nullable().describe('Dạng hiển thị 0912 345 678'),
  displayName: z.string(),
  role: z.enum(ROLE_CODES),
  emailVerifiedAt: z.string().nullable(),
  phoneVerifiedAt: z.string().nullable(),
  deletionRequestedAt: z.string().nullable(),
});

export const sessionListResponseSchema = z.object({
  sessions: z.array(
    z.object({
      id: z.uuid(),
      userAgent: z.string().nullable(),
      lastUsedAt: z.string(),
      expiresAt: z.string(),
      isCurrent: z.boolean(),
    }),
  ),
});

export const errorResponseSchema = z.object({
  statusCode: z.number().int(),
  error: z.string(),
  code: z.string().optional().describe('Mã lỗi ổn định, ví dụ AUTH_INVALID_CREDENTIALS'),
  message: z.union([z.string(), z.array(z.string())]),
  requestId: z.string().optional(),
  path: z.string(),
  timestamp: z.string(),
});

export type RegisterBody = z.infer<typeof registerBodySchema>;
export type LoginBody = z.infer<typeof loginBodySchema>;
export type EmailBody = z.infer<typeof emailBodySchema>;
export type TokenBody = z.infer<typeof tokenBodySchema>;
export type ResetPasswordBody = z.infer<typeof resetPasswordBodySchema>;
export type PhoneRegisterBody = z.infer<typeof phoneRegisterBodySchema>;
export type PhoneOtpRequestBody = z.infer<typeof phoneOtpRequestBodySchema>;
export type PhoneVerifyBody = z.infer<typeof phoneVerifyBodySchema>;
export type PhoneLoginBody = z.infer<typeof phoneLoginBodySchema>;
export type PhoneOtpLoginBody = z.infer<typeof phoneOtpLoginBodySchema>;
export type PhoneResetPasswordBody = z.infer<typeof phoneResetPasswordBodySchema>;
export type UpdateProfileBody = z.infer<typeof updateProfileBodySchema>;
export type PhoneOnlyBody = z.infer<typeof phoneOnlyBodySchema>;
export type ChangePasswordBody = z.infer<typeof changePasswordBodySchema>;
