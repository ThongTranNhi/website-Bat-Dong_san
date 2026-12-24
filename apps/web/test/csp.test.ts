// Content Security Policy của domain Website: mặc định Report-Only, đủ nguồn cho bản đồ, ảnh, font và API.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildCsp, CSP_REPORT_PATH, cspHeader, cspMode } from '../csp.mjs';

const directive = (policy: string, name: string) => policy.split('; ').find((part) => part.startsWith(`${name} `)) ?? '';
/** Danh sách nguồn của một chỉ thị, so khớp CHÍNH XÁC từng nguồn (không so khớp một phần chuỗi). */
const sources = (policy: string, name: string) => directive(policy, name).split(' ').slice(1);
// So khớp đúng nguyên một nguồn (không so chuỗi con): `https://unpkg.com.evil.test` không được tính là unpkg.
const hasSource = (policy: string, name: string, expected: string) =>
  sources(policy, name).some((source) => source === expected);

describe('CSP', () => {
  it('mặc định Report-Only; enforce / off theo CSP_MODE; giá trị lạ làm build dừng', () => {
    assert.equal(cspMode(undefined), 'report-only');
    assert.equal(cspMode(' ENFORCE '), 'enforce');
    assert.equal(cspHeader({ mode: 'report-only', dev: false })?.key, 'Content-Security-Policy-Report-Only');
    assert.equal(cspHeader({ mode: 'enforce', dev: false })?.key, 'Content-Security-Policy');
    assert.equal(cspHeader({ mode: 'off', dev: false }), null);
    assert.throws(() => cspMode('block'));
  });

  it('production: không eval, API cùng domain, chặn plugin / base / iframe lạ, gửi báo cáo về API', () => {
    const policy = buildCsp({ mode: 'enforce' });
    assert.ok(!policy.includes("'unsafe-eval'"));
    assert.equal(directive(policy, 'connect-src'), "connect-src 'self'");
    assert.equal(directive(policy, 'object-src'), "object-src 'none'");
    assert.equal(directive(policy, 'base-uri'), "base-uri 'self'");
    assert.equal(directive(policy, 'frame-ancestors'), "frame-ancestors 'self'");
    assert.equal(directive(policy, 'report-uri'), `report-uri ${CSP_REPORT_PATH}`);
    assert.ok(policy.endsWith('upgrade-insecure-requests'));
  });

  it('cho phép Leaflet (unpkg), Google Fonts, ảnh https (Supabase, ô bản đồ) và ảnh xem trước blob:', () => {
    const policy = buildCsp();
    assert.ok(hasSource(policy, 'script-src', 'https://unpkg.com'));
    assert.ok(hasSource(policy, 'style-src', 'https://fonts.googleapis.com'));
    assert.ok(hasSource(policy, 'font-src', 'https://fonts.gstatic.com'));
    // Không có nguồn script đại diện (wildcard / mọi https) nào lọt vào chính sách.
    for (const name of ['script-src', 'connect-src', 'default-src']) {
      assert.deepEqual(sources(policy, name).filter((source) => ['*', 'https:', 'http:', 'data:'].includes(source)), [], name);
    }
    assert.equal(directive(policy, 'img-src'), "img-src 'self' data: blob: https:");
    assert.ok(!policy.includes('upgrade-insecure-requests'));
  });

  it('máy phát triển: cho eval (Next dev) và API ở cổng 4000', () => {
    const policy = buildCsp({ dev: true });
    assert.ok(hasSource(policy, 'script-src', "'unsafe-eval'"));
    assert.ok(hasSource(policy, 'connect-src', 'http://127.0.0.1:4000'));
  });
});
