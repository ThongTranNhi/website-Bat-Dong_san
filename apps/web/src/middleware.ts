import { NextResponse, type NextRequest } from 'next/server';
import { platformClientIp, proxiedRequestHeaders } from './lib/edge-proxy';

/**
 * /api/v1/* → API trên Render, kèm IP khách (xem lib/edge-proxy.ts). Chỉ hoạt động khi có API_ORIGIN và
 * PROXY_SHARED_SECRET; thiếu một trong hai (máy phát triển) thì rewrite trong next.config.mjs xử lý như cũ.
 */
export function middleware(request: NextRequest): NextResponse {
  const apiOrigin = process.env.API_ORIGIN;
  const secret = process.env.PROXY_SHARED_SECRET;
  if (!apiOrigin || !secret) return NextResponse.next();

  const target = new URL(`${request.nextUrl.pathname}${request.nextUrl.search}`, apiOrigin);
  const clientIp = platformClientIp(request.headers, process.env.VERCEL === '1');
  return NextResponse.rewrite(target, { request: { headers: proxiedRequestHeaders(request.headers, secret, clientIp) } });
}

export const config = {
  // Tải ảnh tin đăng (multipart, tới 10 MB) không đi qua middleware: middleware của Vercel giới hạn body 4.5 MB.
  // Đường dẫn đó do rewrite trong next.config.mjs chuyển tiếp; nó cần đăng nhập và không giới hạn theo IP.
  matcher: ['/api/v1/((?!me/listings/[^/]+/media).*)'],
};
