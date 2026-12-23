import { fileURLToPath } from 'node:url';

/**
 * Định tuyến cùng một domain:
 * - /api/v1/* → NestJS (Nginx làm việc này trên server thật; Next chuyển tiếp khi phát triển) để cookie refresh
 *   (HttpOnly, SameSite=Lax, Path=/api/v1/auth) hoạt động mà không cần CORS.
 * - Đường dẫn không thuộc Next (trang chủ, danh mục, tin tức… của website tĩnh `dist/`) → STATIC_SITE_ORIGIN khi được
 *   khai báo (máy phát triển: http://127.0.0.1:4173). Trên server thật Nginx phục vụ `dist/` trực tiếp.
 */
const API_ORIGIN = process.env.API_ORIGIN ?? 'http://127.0.0.1:4000';
const STATIC_SITE_ORIGIN = process.env.STATIC_SITE_ORIGIN;

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Image Docker: NEXT_OUTPUT=standalone tạo server Node tối giản (.next/standalone). Máy phát triển giữ mặc định.
  ...(process.env.NEXT_OUTPUT === 'standalone'
    ? { output: 'standalone', experimental: { outputFileTracingRoot: fileURLToPath(new URL('../../', import.meta.url)) } }
    : {}),
  async rewrites() {
    return {
      beforeFiles: [],
      afterFiles: [{ source: '/api/v1/:path*', destination: `${API_ORIGIN}/api/v1/:path*` }],
      // Chỉ áp dụng khi không có trang / tệp Next nào khớp: trang chủ và tệp của website tĩnh (.html, script, ảnh…).
      // Đường dẫn khác rơi về trang 404 của Next, giống Nginx (try_files trong dist/, không có thì chuyển cho Next).
      fallback: STATIC_SITE_ORIGIN
        ? [
            { source: '/', destination: `${STATIC_SITE_ORIGIN}/` },
            { source: '/:file(.+\\.(?:html|js|css|svg|png|jpe?g|webp|ico|json|txt|xml))', destination: `${STATIC_SITE_ORIGIN}/:file` },
          ]
        : [],
    };
  },
};

export default nextConfig;
