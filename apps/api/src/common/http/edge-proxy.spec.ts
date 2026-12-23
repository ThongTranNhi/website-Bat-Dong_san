import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { CLIENT_IP_HEADER, edgeProxyClientIp, noStoreByDefault, PROXY_SECRET_HEADER } from './edge-proxy.js';

const SECRET = 'proxy-secret-for-unit-tests-0123456789';

/** Request giả có `ip` là getter trên prototype, giống Express. */
function fakeRequest(headers: Record<string, string>, socketIp = '203.0.113.50'): Request {
  const proto = { get ip() { return socketIp; }, get ips() { return [] as string[]; } };
  const request = Object.create(proto) as Request;
  (request as { headers: Record<string, string> }).headers = { ...headers };
  return request;
}

function run(secret: string | undefined, request: Request): void {
  const next = vi.fn() as unknown as NextFunction;
  edgeProxyClientIp(secret)(request, {} as Response, next);
  expect(next).toHaveBeenCalledOnce();
}

describe('edgeProxyClientIp', () => {
  it('dùng IP khách khi bí mật khớp', () => {
    const request = fakeRequest({ [PROXY_SECRET_HEADER]: SECRET, [CLIENT_IP_HEADER]: '198.51.100.7' });
    run(SECRET, request);
    expect(request.ip).toBe('198.51.100.7');
    expect(request.ips).toEqual(['198.51.100.7']);
  });

  it('nhận IPv6', () => {
    const request = fakeRequest({ [PROXY_SECRET_HEADER]: SECRET, [CLIENT_IP_HEADER]: ' 2001:db8::1 ' });
    run(SECRET, request);
    expect(request.ip).toBe('2001:db8::1');
  });

  it('bỏ qua IP khi bí mật sai, thiếu hoặc API chưa cấu hình bí mật', () => {
    for (const [secret, headers] of [
      [SECRET, { [PROXY_SECRET_HEADER]: `${SECRET}x`, [CLIENT_IP_HEADER]: '198.51.100.7' }],
      [SECRET, { [CLIENT_IP_HEADER]: '198.51.100.7' }],
      [undefined, { [PROXY_SECRET_HEADER]: SECRET, [CLIENT_IP_HEADER]: '198.51.100.7' }],
    ] as const) {
      const request = fakeRequest({ ...headers });
      run(secret, request);
      expect(request.ip).toBe('203.0.113.50');
    }
  });

  it('bỏ qua giá trị không phải IP', () => {
    const request = fakeRequest({ [PROXY_SECRET_HEADER]: SECRET, [CLIENT_IP_HEADER]: '198.51.100.7, 10.0.0.1' });
    run(SECRET, request);
    expect(request.ip).toBe('203.0.113.50');
  });

  it('luôn xóa hai header khỏi request', () => {
    const request = fakeRequest({ [PROXY_SECRET_HEADER]: 'wrong', [CLIENT_IP_HEADER]: '198.51.100.7', accept: 'x' });
    run(SECRET, request);
    expect(request.headers).toEqual({ accept: 'x' });
  });
});

describe('noStoreByDefault', () => {
  it('đặt Cache-Control: no-store', () => {
    const setHeader = vi.fn();
    const next = vi.fn() as unknown as NextFunction;
    noStoreByDefault({} as Request, { setHeader } as unknown as Response, next);
    expect(setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
    expect(next).toHaveBeenCalledOnce();
  });
});
