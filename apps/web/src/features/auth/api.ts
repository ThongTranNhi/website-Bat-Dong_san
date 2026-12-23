/**
 * Client gọi Identity API. Access token chỉ nằm trong bộ nhớ (không localStorage); refresh token là
 * cookie HttpOnly do API đặt, JavaScript không đọc được.
 */

export const API_BASE = '/api/v1';

export type OtpPurpose = 'REGISTER' | 'LOGIN' | 'RESET_PASSWORD';

/** Trường bị trùng khi đăng ký (details "field=email" / "field=phone" của lỗi AUTH_ACCOUNT_EXISTS). */
export function takenFields(error: ApiError): Array<'email' | 'phone'> {
  if (error.code !== 'AUTH_ACCOUNT_EXISTS') return [];
  return error.details.flatMap((item) => (item === 'field=email' ? ['email' as const] : item === 'field=phone' ? ['phone' as const] : []));
}

export interface OtpIssued {
  message: string;
  resendAfterSeconds: number;
  expiresInSeconds: number;
}

export interface AccessToken {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

export interface CurrentUser {
  id: string;
  email: string | null;
  phone: string | null;
  displayName: string;
  role: 'MEMBER' | 'EMPLOYEE' | 'TEAM_LEAD' | 'ADMIN' | 'SUPER_ADMIN';
  status: 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED' | 'DISABLED';
  createdAt: string;
  emailVerifiedAt: string | null;
  phoneVerifiedAt: string | null;
  deletionRequestedAt: string | null;
  /** Xác minh MINH HỌA (Business Demo) — không phải xác minh thật. */
  demoEmailVerifiedAt: string | null;
  demoIdentityVerifiedAt: string | null;
}

/** Số bước xác minh minh họa đã xong (0–2). */
export function demoStepsDone(user: Pick<CurrentUser, 'demoEmailVerifiedAt' | 'demoIdentityVerifiedAt'>): number {
  return (user.demoEmailVerifiedAt ? 1 : 0) + (user.demoIdentityVerifiedAt ? 1 : 0);
}

/** Cấu hình xác thực công khai do API báo (GET /auth/options). */
export interface AuthOptions {
  /** Business Demo: đăng ký một bước, xác minh minh họa, không gửi email / SMS. */
  demoMode: boolean;
  /** Có thể đăng nhập / khôi phục mật khẩu bằng mã gửi qua email. */
  emailCodeSignIn: boolean;
}

export interface SessionView {
  id: string;
  userAgent: string | null;
  lastUsedAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

/** Lỗi API kèm mã ổn định và câu thông báo tiếng Việt cho người dùng. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    message: string,
    readonly retryAfterSeconds?: number,
    /** Chi tiết lỗi 4xx (ví dụ tên các trường còn thiếu khi gửi duyệt). */
    readonly details: string[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const MESSAGES: Record<string, string> = {
  AUTH_INVALID_CREDENTIALS:
    'Email / số điện thoại hoặc mật khẩu không đúng. Sau 5 lần sai, đăng nhập bằng mật khẩu bị tạm khóa 15 phút — bạn vẫn có thể đăng nhập bằng mã gửi qua email.',
  AUTH_PHONE_NOT_VERIFIED: 'Tài khoản chưa được kích hoạt. Vui lòng đăng ký lại bằng email để nhận mã kích hoạt.',
  AUTH_EMAIL_NOT_VERIFIED: 'Tài khoản chưa được kích hoạt. Hãy nhập mã gửi tới email đăng ký để kích hoạt.',
  AUTH_ACCOUNT_EXISTS: 'Email hoặc số điện thoại đã có tài khoản.',
  AUTH_ACCOUNT_DISABLED: 'Tài khoản đang tạm ngưng. Vui lòng liên hệ bộ phận hỗ trợ.',
  AUTH_UNAUTHENTICATED: 'Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.',
  AUTH_TOKEN_INVALID: 'Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.',
  AUTH_TOKEN_EXPIRED: 'Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.',
  AUTH_SESSION_REVOKED: 'Phiên đăng nhập đã kết thúc. Vui lòng đăng nhập lại.',
  AUTH_SESSION_NOT_FOUND: 'Không tìm thấy phiên đăng nhập này.',
  AUTH_CURRENT_PASSWORD_INVALID: 'Mật khẩu hiện tại không đúng.',
  AUTH_RATE_LIMITED: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.',
  SERVICE_UNAVAILABLE: 'Hệ thống đang tạm gián đoạn. Vui lòng thử lại sau ít phút.',
  OTP_INVALID: 'Mã xác minh không đúng hoặc đã hết hạn.',
  OTP_RESEND_TOO_SOON: 'Vui lòng chờ trước khi gửi lại mã.',
  OTP_RATE_LIMITED: 'Bạn đã yêu cầu quá nhiều mã. Vui lòng thử lại sau 1 giờ.',
  OTP_DELIVERY_UNAVAILABLE: 'Hệ thống gửi SMS đang tạm ngưng. Vui lòng thử lại sau hoặc gọi hotline.',
  EMAIL_DELIVERY_UNAVAILABLE: 'Hệ thống gửi email đang tạm ngưng. Vui lòng thử lại sau hoặc gọi hotline 028 7302 3456.',
  EMAIL_DELIVERY_FAILED: 'Chưa gửi được email. Vui lòng thử lại sau ít phút.',
  EMAIL_QUOTA_EXCEEDED: 'Hệ thống tạm ngưng gửi email do quá tải. Vui lòng thử lại sau hoặc gọi hotline 028 7302 3456.',
  PROFILE_EMAIL_NOT_SET: 'Tài khoản chưa có email. Hãy thêm email ở mục "Thêm email".',
  PROFILE_EMAIL_CHANGE_NEEDS_CODE: 'Đổi email cần nhập mã gửi tới email mới (mục "Đổi email").',
  PROFILE_EMAIL_ALREADY_VERIFIED: 'Email đã được xác minh.',
  PROFILE_EMAIL_TAKEN: 'Email này không dùng được. Vui lòng nhập email khác.',
  PROFILE_EMAIL_REQUIRED: 'Tài khoản chưa có số điện thoại đã xác minh nên cần giữ lại email.',
  DEMO_VERIFICATION_REQUIRED: 'Bạn cần hoàn thành xác minh tài khoản (Demo) trước khi đăng tin.',
  DEMO_MODE_DISABLED: 'Chức năng xác minh minh họa không khả dụng.',
  LISTING_NOT_FOUND: 'Không tìm thấy tin đăng.',
  LISTING_INVALID_STATE: 'Thao tác này không thực hiện được ở trạng thái hiện tại của tin.',
  LISTING_INCOMPLETE: 'Tin còn thiếu thông tin bắt buộc.',
  REVISION_LOCKED: 'Tin đang chờ duyệt nên chưa sửa được.',
  REVISION_CONFLICT: 'Tin vừa được thay đổi ở nơi khác. Vui lòng tải lại trang.',
  RENEW_NOT_ALLOWED: 'Chỉ gia hạn được khi tin đã hết hạn hoặc còn tối đa 3 ngày.',
  CATEGORY_NOT_AVAILABLE: 'Loại bất động sản không còn hoạt động.',
  LOCATION_NOT_AVAILABLE: 'Khu vực không còn hoạt động.',
  TRANSACTION_TYPE_NOT_ALLOWED: 'Loại bất động sản này không áp dụng cho hình thức đã chọn.',
  MEDIA_NOT_FOUND: 'Không tìm thấy ảnh.',
  MEDIA_REQUIRED: 'Vui lòng chọn ảnh.',
  MEDIA_TOO_LARGE: 'Ảnh vượt quá 10 MB.',
  MEDIA_UNSUPPORTED: 'Chỉ nhận ảnh JPG, PNG hoặc WebP.',
  MEDIA_TOO_SMALL: 'Ảnh quá nhỏ. Kích thước tối thiểu 600 × 400 px.',
  MEDIA_LIMIT_REACHED: 'Tin đã có quá nhiều ảnh. Hãy xóa bớt ảnh không dùng.',
  MEDIA_IN_USE: 'Ảnh đang thuộc bản đã gửi duyệt hoặc đang hiển thị nên không xóa được.',
  MEDIA_NOT_IN_LISTING: 'Có ảnh không thuộc tin này. Vui lòng tải lại trang.',
  MEDIA_STORAGE_UNAVAILABLE: 'Kho ảnh đang tạm ngưng. Vui lòng thử lại sau.',
  GEOCODING_UNAVAILABLE: 'Tìm địa chỉ đang tạm ngưng. Bạn vẫn có thể bấm lên bản đồ để chọn vị trí.',
};

const NETWORK_MESSAGE = 'Không kết nối được máy chủ. Kiểm tra mạng và thử lại.';

function parseRetryAfter(details: unknown): number | undefined {
  if (!Array.isArray(details)) return undefined;
  for (const item of details) {
    const match = typeof item === 'string' ? /^retryAfterSeconds=(\d+)$/.exec(item) : null;
    if (match) return Number(match[1]);
  }
  return undefined;
}

export async function toApiError(response: Response): Promise<ApiError> {
  let body: { code?: string; details?: unknown } = {};
  try {
    body = (await response.json()) as typeof body;
  } catch {
    // Phản hồi không phải JSON (ví dụ proxy lỗi).
  }
  const code = body.code;
  const retryAfter = parseRetryAfter(body.details);
  let message = (code && MESSAGES[code]) || (response.status === 400 ? 'Thông tin chưa hợp lệ. Vui lòng kiểm tra lại.' : 'Đã có lỗi xảy ra. Vui lòng thử lại.');
  if (code === 'OTP_RESEND_TOO_SOON' && retryAfter) message = `Vui lòng chờ ${retryAfter} giây trước khi gửi lại mã.`;
  if (response.status >= 500 && !code) message = 'Máy chủ đang gặp sự cố. Vui lòng thử lại sau.';
  const details = Array.isArray(body.details) ? body.details.filter((item): item is string => typeof item === 'string') : [];
  return new ApiError(response.status, code, message, retryAfter, details);
}

export async function apiRequest<T>(
  path: string,
  init: { method?: string; body?: unknown; accessToken?: string | null } = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: init.method ?? 'GET',
      credentials: 'same-origin',
      headers: {
        ...(init.body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(init.accessToken ? { authorization: `Bearer ${init.accessToken}` } : {}),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new ApiError(0, 'NETWORK', NETWORK_MESSAGE);
  }
  if (!response.ok) throw await toApiError(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/**
 * Xác thực chính bằng email: đăng ký 2 bước (mã gửi qua email), đăng nhập bằng mã email, quên mật khẩu.
 * Mã chỉ được gửi tới hộp thư; API không bao giờ trả mã trong phản hồi.
 */
export const emailAuthApi = {
  register: (body: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    confirmPassword: string;
    acceptTerms: boolean;
  }) =>
    // Business Demo: tài khoản dùng được ngay (201 + access token); bình thường: mã gửi qua email (202).
    apiRequest<OtpIssued | AccessToken>('/auth/email/register', { method: 'POST', body }),
  sendOtp: (email: string, purpose: OtpPurpose) =>
    apiRequest<OtpIssued>('/auth/email/otp', { method: 'POST', body: { email, purpose } }),
  /** Cần mật khẩu vừa đặt: server chỉ kích hoạt khi mật khẩu khớp (chặn đăng ký đè email chưa xác minh). */
  verifyRegistration: (email: string, code: string, password: string) =>
    apiRequest<AccessToken>('/auth/email/verify', { method: 'POST', body: { email, code, password } }),
  loginWithOtp: (email: string, code: string, rememberMe: boolean) =>
    apiRequest<AccessToken>('/auth/email/login-otp', { method: 'POST', body: { email, code, rememberMe } }),
  resetPassword: (email: string, code: string, password: string, confirmPassword: string) =>
    apiRequest<void>('/auth/email/reset-password', { method: 'POST', body: { email, code, password, confirmPassword } }),
};

/** Đăng nhập bằng email hoặc số điện thoại + mật khẩu (khóa 15 phút sau 5 lần sai). */
export const passwordAuthApi = {
  login: (identifier: string, password: string, rememberMe: boolean) =>
    apiRequest<AccessToken>('/auth/login', { method: 'POST', body: { identifier, password, rememberMe } }),
};

/**
 * Bản demo chưa có nhà cung cấp SMS: mọi thao tác cần mã SMS (xác minh / đổi số) bị ẩn. Chỉ bật khi API đã cấu hình
 * SMS thật (NEXT_PUBLIC_SMS_ENABLED=true lúc build).
 */
export const SMS_ENABLED = process.env.NEXT_PUBLIC_SMS_ENABLED === 'true';

/** Các endpoint công khai của luồng số điện thoại (SMS, giữ lại cho khi có nhà cung cấp SMS). */
export const phoneAuthApi = {
  register: (body: {
    fullName: string;
    phone: string;
    password: string;
    confirmPassword: string;
    email?: string;
    acceptTerms: boolean;
  }) => apiRequest<OtpIssued>('/auth/phone/register', { method: 'POST', body }),
  sendOtp: (phone: string, purpose: OtpPurpose) =>
    apiRequest<OtpIssued>('/auth/phone/otp', { method: 'POST', body: { phone, purpose } }),
  /** Cần mật khẩu vừa đặt khi đăng ký: server chỉ kích hoạt khi mật khẩu khớp (chặn đăng ký đè số chưa xác minh). */
  verifyRegistration: (phone: string, code: string, password: string) =>
    apiRequest<AccessToken>('/auth/phone/verify', { method: 'POST', body: { phone, code, password } }),
  login: (phone: string, password: string, rememberMe: boolean) =>
    apiRequest<AccessToken>('/auth/phone/login', { method: 'POST', body: { phone, password, rememberMe } }),
  loginWithOtp: (phone: string, code: string, rememberMe: boolean) =>
    apiRequest<AccessToken>('/auth/phone/login-otp', { method: 'POST', body: { phone, code, rememberMe } }),
  resetPassword: (phone: string, code: string, password: string, confirmPassword: string) =>
    apiRequest<void>('/auth/phone/reset-password', { method: 'POST', body: { phone, code, password, confirmPassword } }),
};

export function isAccessToken(value: OtpIssued | AccessToken): value is AccessToken {
  return 'accessToken' in value;
}

/** Mặc định an toàn khi chưa tải được cấu hình: ẩn các luồng mã email. */
export const FALLBACK_AUTH_OPTIONS: AuthOptions = { demoMode: false, emailCodeSignIn: false };
