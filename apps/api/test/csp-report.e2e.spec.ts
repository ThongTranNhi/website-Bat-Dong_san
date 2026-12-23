import { createTestApp, type TestApp } from './support/test-app.js';

describe('CSP report endpoint (e2e)', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await createTestApp();
  });

  afterAll(async () => {
    await testApp.app.close();
  });

  const post = (contentType: string, body: string) =>
    fetch(`${testApp.baseUrl}/api/v1/security/csp-report`, { method: 'POST', headers: { 'content-type': contentType }, body });

  it('nhận application/csp-report và application/reports+json, không cần đăng nhập → 204', async () => {
    const legacy = JSON.stringify({ 'csp-report': { 'document-uri': 'https://a.example/', 'violated-directive': 'img-src', 'blocked-uri': 'https://x.example/a.png' } });
    expect((await post('application/csp-report', legacy)).status).toBe(204);
    const modern = JSON.stringify([{ type: 'csp-violation', body: { documentURL: 'https://a.example/', effectiveDirective: 'script-src-elem', blockedURL: 'inline' } }]);
    expect((await post('application/reports+json', modern)).status).toBe(204);
  });

  it('body sai định dạng vẫn 204 (không lộ lỗi), body quá 16 KB bị từ chối', async () => {
    expect((await post('application/csp-report', '{oops')).status).toBe(204);
    expect((await post('application/csp-report', 'x'.repeat(20_000))).status).toBe(413);
  });

  it('các route JSON khác không bị ảnh hưởng', async () => {
    const response = await fetch(`${testApp.baseUrl}/api/v1/leads`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    expect(response.status).toBe(400);
  });
});
