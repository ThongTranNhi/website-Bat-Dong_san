/**
 * Chuyển request /api/v1/* từ Vercel tới API trên Render, kèm IP thật của khách.
 *
 * Request tới Render đi qua máy chủ Vercel, nên API chỉ thấy IP của Vercel; giới hạn tần suất theo IP (đăng nhập, form
 * công khai) sẽ thành giới hạn chung cho mọi khách. Middleware gửi kèm IP khách và một bí mật dùng chung
 * (PROXY_SHARED_SECRET, chỉ có ở server, không bao giờ vào bundle trình duyệt); API chỉ tin IP khi bí mật khớp.
 */

export const PROXY_SECRET_HEADER = 'x-asteria-proxy-secret';
export const CLIENT_IP_HEADER = 'x-asteria-client-ip';

const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const IPV6 = /^[0-9a-f:.]{2,45}$/i;

function looksLikeIp(value: string): boolean {
  return IPV4.test(value) || (value.includes(':') && IPV6.test(value));
}

/**
 * IP khách do nền tảng đặt. Chỉ tin trên Vercel: Vercel ghi đè `x-real-ip` / `x-forwarded-for` bằng IP kết nối thật, nên
 * khách không tự đặt được. Ở nơi khác (máy phát triển) trả `null` để API dùng cách lấy IP mặc định.
 */
export function platformClientIp(headers: Headers, onVercel: boolean): string | null {
  if (!onVercel) return null;
  const candidates = [headers.get('x-real-ip'), headers.get('x-forwarded-for')?.split(',')[0]];
  for (const candidate of candidates) {
    const value = candidate?.trim();
    if (value && looksLikeIp(value)) return value;
  }
  return null;
}

/** Header gửi tới API: bỏ mọi giá trị khách tự đặt cho hai header nội bộ, chỉ thêm lại khi có IP đáng tin. */
export function proxiedRequestHeaders(incoming: Headers, secret: string, clientIp: string | null): Headers {
  const headers = new Headers(incoming);
  headers.delete(PROXY_SECRET_HEADER);
  headers.delete(CLIENT_IP_HEADER);
  if (clientIp) {
    headers.set(PROXY_SECRET_HEADER, secret);
    headers.set(CLIENT_IP_HEADER, clientIp);
  }
  return headers;
}

/**
 * Bản Preview của Vercel (nhánh tính năng, PR) dùng chung API và database production. Mặc định Preview chỉ đọc: mọi
 * request ghi bị chặn ở đây, trừ đăng nhập / làm mới phiên / đăng xuất để xem được trang thành viên và Admin.
 * Chủ dự án có thể mở ghi cho một Preview cụ thể bằng biến PREVIEW_ALLOW_WRITES=true (môi trường Preview trên Vercel).
 */
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
// Báo cáo CSP của trình duyệt chỉ ghi log, không ghi database.
const PREVIEW_WRITABLE_PATHS = new Set(['/api/v1/auth/login', '/api/v1/auth/refresh', '/api/v1/auth/logout', '/api/v1/security/csp-report']);

export function isPreviewReadOnly(env: Record<string, string | undefined>): boolean {
  return env.VERCEL_ENV === 'preview' && env.PREVIEW_ALLOW_WRITES !== 'true';
}

export function blockedInReadOnlyPreview(method: string, pathname: string): boolean {
  return !SAFE_METHODS.has(method.toUpperCase()) && !PREVIEW_WRITABLE_PATHS.has(pathname.replace(/\/+$/, ''));
}

export const PREVIEW_READ_ONLY_BODY = {
  statusCode: 403,
  error: 'Forbidden',
  message: 'Bản Preview chỉ đọc: không ghi vào dữ liệu thật. Hãy thao tác trên website chính thức.',
};
