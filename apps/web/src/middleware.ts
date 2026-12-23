import { NextResponse, type NextRequest } from 'next/server';
import {
  blockedInReadOnlyPreview,
  isPreviewReadOnly,
  platformClientIp,
  PREVIEW_READ_ONLY_BODY,
  proxiedRequestHeaders,
} from './lib/edge-proxy';

/**
 * /api/v1/* → API trên Render, kèm IP khách (xem lib/edge-proxy.ts). Chỉ chuyển tiếp khi có API_ORIGIN và
 * PROXY_SHARED_SECRET; thiếu một trong hai (máy phát triển) thì rewrite trong next.config.mjs xử lý như cũ.
 * Trên bản Preview của Vercel, request ghi bị chặn trước khi tới API (Preview dùng chung database production).
 */
export function middleware(request: NextRequest): NextResponse {
  if (isPreviewReadOnly(process.env) && blockedInReadOnlyPreview(request.method, request.nextUrl.pathname)) {
    return NextResponse.json(PREVIEW_READ_ONLY_BODY, { status: 403, headers: { 'cache-control': 'no-store' } });
  }

  const apiOrigin = process.env.API_ORIGIN;
  const secret = process.env.PROXY_SHARED_SECRET;
  if (!apiOrigin || !secret) return NextResponse.next();

  const target = new URL(`${request.nextUrl.pathname}${request.nextUrl.search}`, apiOrigin);
  const clientIp = platformClientIp(request.headers, process.env.VERCEL === '1');
  return NextResponse.rewrite(target, { request: { headers: proxiedRequestHeaders(request.headers, secret, clientIp) } });
}

export const config = {
  // Tải ảnh tin đăng (multipart, tới 10 MB) không đi qua middleware: middleware của Vercel giới hạn body 4.5 MB.
  // Đường dẫn đó do rewrite trong next.config.mjs chuyển tiếp (trên Preview chỉ đọc thì không có rewrite đó);
  // nó cần đăng nhập và không giới hạn theo IP.
  matcher: ['/api/v1/((?!me/listings/[^/]+/media).*)'],
};
