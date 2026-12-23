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

/** Email hoặc số di động Việt Nam. */
const identifierField = z
  .string()
  .trim()
  .min(1)
  .max(254)
  .refine((value) => (value.includes('@') ? z.email().safeParse(value).success : normalizePhone(value) !== null), {
    message: 'Nhập email hoặc số di động Việt Nam hợp lệ',
  });

/**
 * Đăng nhập bằng mật khẩu: `identifier` là email hoặc số điện thoại. Vẫn nhận `email` (dạng cũ) để client cũ
 * không hỏng; phải có đúng một trong hai.
 */
export const loginBodySchema = z
  .strictObject({
    identifier: identifierField.optional(),
    email: emailField.optional(),
    // Khi đăng nhập chỉ giới hạn độ dài tối đa, không áp quy tắc tối thiểu.
    password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
    /** Không gửi = phiên lâu dài như hành vi cũ của /auth/login; web mới luôn gửi giá trị rõ ràng. */
    rememberMe: z.boolean().optional(),
  })
  .refine((body) => (body.identifier === undefined) !== (body.email === undefined), {
    message: 'Cần đúng một trong hai: identifier hoặc email',
    path: ['identifier'],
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

// ----- Email + OTP email (kênh xác thực chính) -----

/** Họ tên: chữ (mọi ngôn ngữ, có dấu), khoảng trắng, dấu chấm, nháy, gạch. Không số, không đường dẫn. */
const personNameField = z
  .string()
  .trim()
  .min(2)
  .max(100)
  .regex(/^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u, 'Họ tên chỉ gồm chữ cái và khoảng trắng');

export const emailRegisterBodySchema = z
  .strictObject({
    fullName: personNameField,
    email: emailField,
    phone: phoneField,
    password: newPasswordField,
    confirmPassword: z.string().max(PASSWORD_MAX_LENGTH),
    acceptTerms: z.literal(true, { message: 'Cần đồng ý điều khoản sử dụng' }),
  })
  .refine(passwordsMatch, MISMATCH);

export const emailOtpRequestBodySchema = z.strictObject({
  email: emailField,
  purpose: z.enum(OTP_PUBLIC_PURPOSES),
});

/** Như phoneVerifyBodySchema: mã email (chủ email) + mật khẩu đã đặt khi đăng ký (người đăng ký). */
export const emailVerifyBodySchema = z.strictObject({ email: emailField, code: otpCodeField, password: loginPasswordField });

export const emailOtpLoginBodySchema = z.strictObject({
  email: emailField,
  code: otpCodeField,
  rememberMe: z.boolean().default(false),
});

export const emailResetPasswordBodySchema = z
  .strictObject({
    email: emailField,
    code: otpCodeField,
    password: newPasswordField,
    confirmPassword: z.string().max(PASSWORD_MAX_LENGTH),
  })
  .refine(passwordsMatch, MISMATCH);

export const codeOnlyBodySchema = z.strictObject({ code: otpCodeField });

/** Đổi / thêm email: bước 1 cần mật khẩu hiện tại; mã gửi tới email mới. */
export const emailChangeRequestBodySchema = z.strictObject({ email: emailField, currentPassword: loginPasswordField });
/** Đổi / thêm email: bước 2, mã nhận được ở email mới. */
export const emailChangeConfirmBodySchema = z.strictObject({ email: emailField, code: otpCodeField });

// ----- Hồ sơ của tôi -----

export const updateProfileBodySchema = z
  .strictObject({
    fullName: z.string().trim().min(2).max(100).optional(),
    email: optionalEmailField,
    /** Bắt buộc khi gỡ email ĐÃ xác minh (email là kênh khôi phục tài khoản). */
    currentPassword: loginPasswordField.optional(),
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
  status: z.enum(['PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'DISABLED']),
  createdAt: z.string(),
  demoEmailVerifiedAt: z.string().nullable().describe('Business Demo: hoàn thành xác minh email MINH HỌA (không phải xác minh thật)'),
  demoIdentityVerifiedAt: z.string().nullable().describe('Business Demo: hoàn thành xác minh CCCD MINH HỌA (không lưu dữ liệu giấy tờ)'),
});

/** Cách xác thực đang bật, để giao diện ẩn các luồng không dùng được (không chứa cấu hình bí mật). */
export const authOptionsResponseSchema = z.object({
  demoMode: z.boolean().describe('Business Demo: đăng ký không OTP, xác minh email / CCCD minh họa trước khi đăng tin'),
  emailCodeSignIn: z.boolean().describe('Đăng nhập bằng mã email và quên mật khẩu qua email đang dùng được'),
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
export type EmailRegisterBody = z.infer<typeof emailRegisterBodySchema>;
export type EmailOtpRequestBody = z.infer<typeof emailOtpRequestBodySchema>;
export type EmailVerifyBody = z.infer<typeof emailVerifyBodySchema>;
export type EmailOtpLoginBody = z.infer<typeof emailOtpLoginBodySchema>;
export type EmailResetPasswordBody = z.infer<typeof emailResetPasswordBodySchema>;
export type CodeOnlyBody = z.infer<typeof codeOnlyBodySchema>;
export type EmailChangeRequestBody = z.infer<typeof emailChangeRequestBodySchema>;
export type EmailChangeConfirmBody = z.infer<typeof emailChangeConfirmBodySchema>;
export type PhoneRegisterBody = z.infer<typeof phoneRegisterBodySchema>;
export type PhoneOtpRequestBody = z.infer<typeof phoneOtpRequestBodySchema>;
export type PhoneVerifyBody = z.infer<typeof phoneVerifyBodySchema>;
export type PhoneLoginBody = z.infer<typeof phoneLoginBodySchema>;
export type PhoneOtpLoginBody = z.infer<typeof phoneOtpLoginBodySchema>;
export type PhoneResetPasswordBody = z.infer<typeof phoneResetPasswordBodySchema>;
export type UpdateProfileBody = z.infer<typeof updateProfileBodySchema>;
export type PhoneOnlyBody = z.infer<typeof phoneOnlyBodySchema>;
export type ChangePasswordBody = z.infer<typeof changePasswordBodySchema>;
