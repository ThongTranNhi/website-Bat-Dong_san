// Chuyển IP khách tới API: chỉ tin header do Vercel đặt, và luôn bỏ header nội bộ khách tự gửi.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  blockedInReadOnlyPreview,
  CLIENT_IP_HEADER,
  isPreviewReadOnly,
  platformClientIp,
  PROXY_SECRET_HEADER,
  proxiedRequestHeaders,
} from '../src/lib/edge-proxy.ts';

const SECRET = 'shared-secret-for-tests-0123456789abcdef';

describe('platformClientIp', () => {
  it('trên Vercel: lấy x-real-ip, sau đó phần tử đầu của x-forwarded-for', () => {
    assert.equal(platformClientIp(new Headers({ 'x-real-ip': '198.51.100.7' }), true), '198.51.100.7');
    assert.equal(platformClientIp(new Headers({ 'x-forwarded-for': '2001:db8::1, 10.0.0.1' }), true), '2001:db8::1');
  });

  it('ngoài Vercel không tin header nào', () => {
    assert.equal(platformClientIp(new Headers({ 'x-real-ip': '198.51.100.7' }), false), null);
  });

  it('bỏ qua giá trị không phải IP', () => {
    assert.equal(platformClientIp(new Headers({ 'x-real-ip': 'evil; drop' }), true), null);
    assert.equal(platformClientIp(new Headers({ 'x-real-ip': '999.1.1.1' }), true), null);
  });
});

describe('proxiedRequestHeaders', () => {
  it('xóa header nội bộ khách tự gửi khi không có IP đáng tin', () => {
    const headers = proxiedRequestHeaders(
      new Headers({ [PROXY_SECRET_HEADER]: 'forged', [CLIENT_IP_HEADER]: '1.2.3.4', accept: 'application/json' }),
      SECRET,
      null,
    );
    assert.equal(headers.get(PROXY_SECRET_HEADER), null);
    assert.equal(headers.get(CLIENT_IP_HEADER), null);
    assert.equal(headers.get('accept'), 'application/json');
  });

  it('ghi đè bằng bí mật và IP thật', () => {
    const headers = proxiedRequestHeaders(new Headers({ [CLIENT_IP_HEADER]: '1.2.3.4' }), SECRET, '198.51.100.7');
    assert.equal(headers.get(PROXY_SECRET_HEADER), SECRET);
    assert.equal(headers.get(CLIENT_IP_HEADER), '198.51.100.7');
  });
});

describe('Preview chỉ đọc', () => {
  it('chỉ bật trên Preview của Vercel, tắt được bằng PREVIEW_ALLOW_WRITES=true', () => {
    assert.equal(isPreviewReadOnly({ VERCEL_ENV: 'preview' }), true);
    assert.equal(isPreviewReadOnly({ VERCEL_ENV: 'preview', PREVIEW_ALLOW_WRITES: 'true' }), false);
    assert.equal(isPreviewReadOnly({ VERCEL_ENV: 'production' }), false);
    assert.equal(isPreviewReadOnly({}), false);
  });

  it('chặn request ghi, cho phép đọc và đăng nhập / làm mới phiên / đăng xuất', () => {
    assert.equal(blockedInReadOnlyPreview('GET', '/api/v1/listings'), false);
    assert.equal(blockedInReadOnlyPreview('head', '/api/v1/listings'), false);
    assert.equal(blockedInReadOnlyPreview('POST', '/api/v1/auth/login'), false);
    assert.equal(blockedInReadOnlyPreview('POST', '/api/v1/auth/refresh/'), false);
    assert.equal(blockedInReadOnlyPreview('POST', '/api/v1/auth/logout'), false);
    assert.equal(blockedInReadOnlyPreview('POST', '/api/v1/auth/register'), true);
    assert.equal(blockedInReadOnlyPreview('POST', '/api/v1/leads'), true);
    assert.equal(blockedInReadOnlyPreview('PATCH', '/api/v1/me/listings/abc'), true);
    assert.equal(blockedInReadOnlyPreview('DELETE', '/api/v1/me/favorites/abc'), true);
  });
});
