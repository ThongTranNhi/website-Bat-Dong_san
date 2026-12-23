import { parseCspReports, redactUrl } from './csp-report.js';

describe('parseCspReports', () => {
  it('report-uri (application/csp-report): giữ chỉ thị, bỏ query string', () => {
    const body = JSON.stringify({
      'csp-report': {
        'document-uri': 'https://asteria.example/category.html?group=ban&token=abc',
        'violated-directive': 'script-src-elem',
        'effective-directive': 'script-src-elem',
        'blocked-uri': 'https://evil.example/x.js?user=a@b.c',
        'source-file': 'https://asteria.example/app.js',
        'line-number': 12,
        disposition: 'report',
      },
    });
    expect(parseCspReports(body)).toEqual([
      {
        directive: 'script-src-elem',
        blocked: 'https://evil.example/x.js',
        document: 'https://asteria.example/category.html',
        source: 'https://asteria.example/app.js',
        line: 12,
        disposition: 'report',
      },
    ]);
  });

  it('Reporting API (application/reports+json): nhiều báo cáo, tối đa 5, bỏ loại khác', () => {
    const one = { type: 'csp-violation', body: { documentURL: 'https://a.example/', effectiveDirective: 'img-src', blockedURL: 'data:image/png;base64,AAA', disposition: 'enforce' } };
    const body = [{ type: 'deprecation', body: {} }, ...Array.from({ length: 8 }, () => one)];
    const result = parseCspReports(body);
    expect(result).toHaveLength(4);
    expect(result[0]).toEqual({ directive: 'img-src', blocked: 'data', document: 'https://a.example/', source: null, line: null, disposition: 'enforce' });
  });

  it('từ khóa inline / eval giữ nguyên; body sai định dạng → rỗng', () => {
    const report = (blocked: unknown) => ({ 'csp-report': { 'document-uri': 'https://a.example/x', 'violated-directive': 'script-src', 'blocked-uri': blocked } });
    expect(parseCspReports(report('inline'))[0]?.blocked).toBe('inline');
    expect(parseCspReports(report('eval'))[0]?.blocked).toBe('eval');
    expect(parseCspReports(report(42))[0]?.blocked).toBe('unknown');
    expect(parseCspReports('{not json')).toEqual([]);
    expect(parseCspReports({ 'csp-report': { 'violated-directive': 'x' } })).toEqual([]);
    expect(parseCspReports({ 'csp-report': { 'document-uri': 'https://a.example/', 'violated-directive': '<script>' } })).toEqual([]);
    expect(parseCspReports(null)).toEqual([]);
  });

  it('redactUrl bỏ thông tin đăng nhập, query, fragment và cắt độ dài', () => {
    expect(redactUrl('https://user:pass@a.example/p/q?x=1#y')).toBe('https://a.example/p/q');
    expect(redactUrl(`https://a.example/${'x'.repeat(500)}`)).toHaveLength(200);
    expect(redactUrl('not a url with spaces')).toBeNull();
  });
});
