import { createHash, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { NextFunction, Request, Response } from 'express';

export const PROXY_SECRET_HEADER = 'x-asteria-proxy-secret';
export const CLIENT_IP_HEADER = 'x-asteria-client-ip';

function digest(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

function overrideClientIp(request: Request, ip: string): void {
  // Express khai báo `ip` / `ips` là getter trên prototype; thuộc tính riêng của request được ưu tiên.
  Object.defineProperty(request, 'ip', { value: ip, configurable: true, enumerable: true });
  Object.defineProperty(request, 'ips', { value: [ip], configurable: true, enumerable: true });
}

/**
 * IP thật của khách khi request đi qua proxy tin cậy (middleware của apps/web trên Vercel → Render).
 *
 * Trên Render, `trust proxy` chỉ tin load balancer nội bộ, nên `req.ip` là IP máy chủ Vercel: mọi khách sẽ dùng chung
 * một bộ đếm giới hạn tần suất. Proxy của mình gửi kèm bí mật dùng chung và IP khách; chỉ khi bí mật khớp (so sánh
 * thời gian hằng) thì IP đó mới được dùng. Gọi thẳng vào Render với header tự đặt không có tác dụng.
 * Hai header luôn bị xóa khỏi request để không đi tiếp vào log hay handler.
 */
export function edgeProxyClientIp(sharedSecret: string | undefined) {
  const expected = sharedSecret ? digest(sharedSecret) : null;

  return (request: Request, _response: Response, next: NextFunction): void => {
    const provided = request.headers[PROXY_SECRET_HEADER];
    const clientIp = request.headers[CLIENT_IP_HEADER];
    delete request.headers[PROXY_SECRET_HEADER];
    delete request.headers[CLIENT_IP_HEADER];

    if (expected && typeof provided === 'string' && typeof clientIp === 'string') {
      const candidate = clientIp.trim();
      if (timingSafeEqual(digest(provided), expected) && isIP(candidate) !== 0) overrideClientIp(request, candidate);
    }
    next();
  };
}

/**
 * Mặc định không cho CDN / trình duyệt lưu phản hồi API. Vercel lưu phản hồi của external rewrite nếu origin cho phép
 * cache, nên phản hồi có dữ liệu riêng tư (phiên, hồ sơ, CRM) phải luôn có `no-store`. Handler cần cache (ảnh công khai)
 * tự đặt lại Cache-Control và ghi đè giá trị này.
 */
export function noStoreByDefault(_request: Request, response: Response, next: NextFunction): void {
  response.setHeader('Cache-Control', 'no-store');
  next();
}
