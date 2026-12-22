/**
 * Client gọi API. Access token chỉ nằm trong bộ nhớ; refresh token là cookie HttpOnly (Path=/api/v1/auth)
 * nên admin phải cùng origin với API (dev: proxy của Vite; production: Nginx).
 */
export const API_BASE = '/api/v1';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | null,
    message: string,
    readonly details: string[] = [],
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
  }
}

const MESSAGES: Record<string, string> = {
  AUTH_INVALID_CREDENTIALS: 'Email / số điện thoại hoặc mật khẩu không đúng.',
  AUTH_ACCOUNT_DISABLED: 'Tài khoản không được phép đăng nhập.',
  AUTH_FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
  AUTH_UNAUTHENTICATED: 'Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.',
  ADMIN_USER_NOT_FOUND: 'Không tìm thấy tài khoản.',
  ADMIN_USER_STATUS_CONFLICT: 'Trạng thái tài khoản đã thay đổi. Hãy tải lại danh sách.',
  MODERATION_CHECKLIST_INCOMPLETE: 'Cần đánh dấu đạt tất cả tiêu chí trước khi duyệt.',
  MODERATION_ALREADY_DECIDED: 'Bản này đã được xử lý (có thể bởi người khác). Hãy tải lại.',
  MODERATION_SELF_REVIEW: 'Không được tự duyệt tin của chính mình.',
  AUTH_RATE_LIMITED: 'Thao tác quá nhanh. Vui lòng thử lại sau ít giây.',
  RATE_LIMITED: 'Thao tác quá nhanh. Vui lòng thử lại sau ít giây.',
};

const NETWORK_MESSAGE = 'Không kết nối được máy chủ. Kiểm tra mạng hoặc API.';

async function toApiError(response: Response): Promise<ApiError> {
  let body: { code?: unknown; message?: unknown; details?: unknown } = {};
  try {
    body = (await response.json()) as typeof body;
  } catch {
    // Không phải JSON.
  }
  const code = typeof body.code === 'string' ? body.code : response.status === 429 ? 'RATE_LIMITED' : null;
  const retryAfter = Number(response.headers.get('retry-after')) || undefined;
  const details = Array.isArray(body.details) ? body.details.filter((item): item is string => typeof item === 'string') : [];
  const fallback = response.status === 400 ? 'Dữ liệu chưa hợp lệ.' : response.status >= 500 ? 'Máy chủ đang gặp sự cố.' : 'Đã có lỗi xảy ra.';
  return new ApiError(response.status, code, (code && MESSAGES[code]) || fallback, details, retryAfter);
}

export async function rawRequest<T>(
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

/** Lỗi tạm thời (mạng, 429, 5xx): không được coi là hết phiên. */
export function isTransient(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 0 || error.status === 429 || error.status >= 500);
}

export function query(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  const text = search.toString();
  return text ? `?${text}` : '';
}
