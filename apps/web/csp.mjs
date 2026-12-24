/**
 * Content Security Policy cho domain Website (trang tĩnh dist/, trang thành viên Next, Admin qua /admin).
 *
 * CSP_MODE: `report-only` (mặc định: trình duyệt chỉ báo cáo, không chặn), `enforce` (chặn), `off`.
 * Chạy Report-Only trước, xem log "CSP violation" của API trên Render, rồi mới chuyển `enforce`.
 *
 * Website tĩnh có script và thuộc tính onclick viết thẳng trong HTML, Next chèn script khởi tạo không có nonce, nên
 * script-src cần 'unsafe-inline'. Chính sách vẫn chặn script từ domain lạ, plugin, <base> và form gửi ra ngoài,
 * nhúng trang vào iframe của site khác, và kết nối API tới domain khác.
 * - Bản đồ: Leaflet từ unpkg.com; ô bản đồ OpenStreetMap / Google là ảnh (img-src https:).
 * - Ảnh: Supabase Storage, Unsplash, báo điện tử… (img-src https:); ảnh xem trước khi tải lên dùng blob:.
 * - Font: Google Fonts (trang tĩnh); trang Next tự phục vụ font (next/font).
 */
export const CSP_REPORT_PATH = '/api/v1/security/csp-report';

const MODES = new Set(['report-only', 'enforce', 'off']);

export function cspMode(value) {
  const mode = (value ?? '').trim().toLowerCase() || 'report-only';
  if (!MODES.has(mode)) throw new Error(`CSP_MODE không hợp lệ: "${value}" (report-only | enforce | off)`);
  return mode;
}

/** @param {{ dev?: boolean, mode?: string, devApiOrigin?: string }} options */
export function buildCsp({ dev = false, mode = 'report-only', devApiOrigin = 'http://127.0.0.1:4000' } = {}) {
  const directives = {
    'default-src': ["'self'"],
    'script-src': ["'self'", "'unsafe-inline'", 'https://unpkg.com', ...(dev ? ["'unsafe-eval'"] : [])],
    'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://unpkg.com'],
    'font-src': ["'self'", 'data:', 'https://fonts.gstatic.com'],
    'img-src': ["'self'", 'data:', 'blob:', 'https:'],
    'connect-src': ["'self'", ...(dev ? [devApiOrigin, 'http://localhost:4000', 'ws:'] : [])],
    'media-src': ["'self'"],
    'worker-src': ["'self'", 'blob:'],
    'manifest-src': ["'self'"],
    'frame-src': ["'none'"],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'self'"],
    'report-uri': [CSP_REPORT_PATH],
  };
  const parts = Object.entries(directives).map(([name, values]) => `${name} ${values.join(' ')}`);
  if (mode === 'enforce' && !dev) parts.push('upgrade-insecure-requests');
  return parts.join('; ');
}

/** Header CSP theo chế độ; `null` khi tắt. */
export function cspHeader({ mode, dev }) {
  if (mode === 'off') return null;
  return {
    key: mode === 'enforce' ? 'Content-Security-Policy' : 'Content-Security-Policy-Report-Only',
    value: buildCsp({ dev, mode }),
  };
}
