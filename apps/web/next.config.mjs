/**
 * Khi phát triển, trình duyệt gọi /api/v1/* trên cùng origin với website; Next chuyển tiếp tới NestJS.
 * Nhờ vậy cookie refresh (HttpOnly, SameSite=Lax, Path=/api/v1/auth) hoạt động mà không cần CORS.
 * Trên server thật, Nginx định tuyến /api tới API trực tiếp.
 */
const API_ORIGIN = process.env.API_ORIGIN ?? 'http://127.0.0.1:4000';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async rewrites() {
    return [{ source: '/api/v1/:path*', destination: `${API_ORIGIN}/api/v1/:path*` }];
  },
};

export default nextConfig;
