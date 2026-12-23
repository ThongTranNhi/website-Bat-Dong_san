import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cspHeader, cspMode } from './csp.mjs';

/**
 * Một domain cho cả hệ thống (Vercel):
 * - Website tĩnh `dist/` được chép vào `public/` lúc build trên Vercel (scripts/embed-static-site.mjs): trang chủ,
 *   danh mục, tin tức… giữ nguyên nội dung. `/` → `/index.html`.
 * - /api/v1/* → API NestJS trên Render (API_ORIGIN). Middleware (src/middleware.ts) chuyển tiếp kèm IP khách; rewrite ở
 *   đây dùng cho đường dẫn tải ảnh và máy phát triển. Cùng domain nên cookie refresh (HttpOnly, SameSite=Lax,
 *   Path=/api/v1/auth) hoạt động không cần CORS.
 * - /admin/* → project Vercel của Admin Dashboard (ADMIN_ORIGIN): Website và Admin dùng chung domain, nên dùng chung
 *   phiên đăng nhập (cùng cookie refresh).
 * - Máy phát triển: đường dẫn không thuộc Next chuyển sang STATIC_SITE_ORIGIN (http://127.0.0.1:4173) nếu có khai báo.
 */
const API_ORIGIN = process.env.API_ORIGIN ?? 'http://127.0.0.1:4000';
const ADMIN_ORIGIN = process.env.ADMIN_ORIGIN;
const STATIC_SITE_ORIGIN = process.env.STATIC_SITE_ORIGIN;
// Bản Preview của Vercel chỉ đọc (xem src/lib/edge-proxy.ts): không chuyển tiếp đường dẫn tải ảnh, vốn không đi qua middleware.
const PREVIEW_READ_ONLY = process.env.VERCEL_ENV === 'preview' && process.env.PREVIEW_ALLOW_WRITES !== 'true';
const API_REWRITE = PREVIEW_READ_ONLY
  ? { source: '/api/v1/:path((?!me/listings/[^/]+/media).*)', destination: `${API_ORIGIN}/api/v1/:path` }
  : { source: '/api/v1/:path*', destination: `${API_ORIGIN}/api/v1/:path*` };
const STATIC_SITE_EMBEDDED = existsSync(fileURLToPath(new URL('./public/index.html', import.meta.url)));

// Content Security Policy: mặc định Report-Only (xem csp.mjs). Đặt CSP_MODE=enforce lúc build để thực thi.
const CSP = cspHeader({ mode: cspMode(process.env.CSP_MODE), dev: process.env.NODE_ENV !== 'production' });

const SECURITY_HEADERS = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), payment=(), geolocation=(self)' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
  ...(CSP ? [CSP] : []),
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: SECURITY_HEADERS }];
  },
  async rewrites() {
    const admin = ADMIN_ORIGIN
      ? [
          { source: '/admin', destination: `${ADMIN_ORIGIN}/admin/` },
          { source: '/admin/:path*', destination: `${ADMIN_ORIGIN}/admin/:path*` },
        ]
      : [];
    return {
      beforeFiles: [],
      afterFiles: [API_REWRITE, ...admin],
      // Chỉ áp dụng khi không có trang / tệp Next nào khớp. Đường dẫn khác rơi về trang 404 của Next.
      fallback: STATIC_SITE_EMBEDDED
        ? [{ source: '/', destination: '/index.html' }]
        : STATIC_SITE_ORIGIN
          ? [
              { source: '/', destination: `${STATIC_SITE_ORIGIN}/` },
              { source: '/:file(.+\\.(?:html|js|css|svg|png|jpe?g|webp|ico|json|txt|xml))', destination: `${STATIC_SITE_ORIGIN}/:file` },
            ]
          : [],
    };
  },
};

export default nextConfig;
