// "Báo cáo tin này" (trang danh mục): chỉ tin từ API, gửi đúng body, mọi lỗi thành thông báo thân thiện.
// Chạy: pnpm test:website
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const DIST = fileURLToPath(new URL('../../dist/', import.meta.url));
const SOURCE = readFileSync(DIST + 'listing-report.js', 'utf8');
const CATEGORY = readFileSync(DIST + 'category.html', 'utf8');

function load() {
  const window = { location: { hostname: 'example.test' } };
  const document = { getElementById: () => null };
  const context = vm.createContext({ window, document, fetch: undefined, AbortController, setTimeout, clearTimeout, JSON });
  vm.runInContext(SOURCE, context, { filename: 'listing-report.js' });
  return window.AsteriaListingReport;
}

const reply = (status, body = {}) => Promise.resolve({ status, ok: status >= 200 && status < 300, json: () => Promise.resolve(body) });

test('Báo cáo tin: chỉ tin lấy từ API, slug hợp lệ', () => {
  const report = load();
  assert.equal(report.reportable({ id: 'can-ho-q2-abc123' }, { source: 'api' }), true);
  assert.equal(report.reportable({ id: 'can-ho-q2-abc123' }, { source: 'static' }), false);
  assert.equal(report.reportable({ id: '../admin' }, { source: 'api' }), false);
  assert.equal(report.reportable(null, { source: 'api' }), false);
});

test('Báo cáo tin: POST đúng đường dẫn và body, bỏ chi tiết rỗng', async () => {
  const report = load();
  const calls = [];
  const result = await report.send('can-ho-q2-abc123', { reason: 'ALREADY_SOLD', detail: '   ', website: '' }, (url, init) => {
    calls.push({ url, init });
    return reply(202, { message: 'ok' });
  });
  assert.equal(result.ok, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/api/v1/listings/can-ho-q2-abc123/reports');
  assert.equal(calls[0].init.method, 'POST');
  assert.deepEqual(JSON.parse(calls[0].init.body), { reason: 'ALREADY_SOLD' });
});

test('Báo cáo tin: lý do sai hoặc slug sai không gọi API', async () => {
  const report = load();
  let called = false;
  const fetch = () => { called = true; return reply(202); };
  assert.equal((await report.send('can-ho', { reason: 'HACK' }, fetch)).ok, false);
  assert.equal((await report.send('Bad Slug', { reason: 'SPAM' }, fetch)).ok, false);
  assert.equal((await report.send('can-ho', { reason: 'SPAM', detail: 'x'.repeat(1001) }, fetch)).ok, false);
  assert.equal(called, false);
});

test('Báo cáo tin: 404, 429, 400, 403 (Preview chỉ đọc), 500 và mất mạng → thông báo, không ném lỗi', async () => {
  const report = load();
  const message = async (fetch) => (await report.send('can-ho', { reason: 'SPAM' }, fetch)).message;
  assert.match(await message(() => reply(404)), /không còn hiển thị/);
  assert.match(await message(() => reply(429)), /nhiều báo cáo/);
  assert.match(await message(() => reply(400)), /chưa hợp lệ/);
  assert.match(await message(() => reply(403, { message: 'Bản Preview chỉ đọc' })), /Preview chỉ đọc/);
  assert.match(await message(() => reply(503)), /đang bận/);
  assert.match(await message(() => Promise.reject(new TypeError('offline'))), /Không kết nối/);
});

test('Báo cáo tin: trang danh mục có form, lý do khớp API và popup gọi bind()', () => {
  for (const reason of ['FAKE_LISTING', 'WRONG_INFORMATION', 'ALREADY_SOLD', 'SCAM', 'SPAM', 'OTHER']) {
    assert.ok(CATEGORY.includes(`<option value="${reason}">`), reason);
  }
  assert.ok(CATEGORY.includes('<script src="listing-report.js?v=1"></script>'));
  assert.ok(CATEGORY.includes('window.AsteriaListingReport.bind(item)'));
  assert.ok(CATEGORY.includes('id="modal-report" hidden'));
});
