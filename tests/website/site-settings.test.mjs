// Hotline trên website lấy từ Cài đặt (GET /settings/public); API lỗi, chậm hoặc giá trị sai → giữ số tĩnh.
// Chạy: pnpm test:website
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const DIST = fileURLToPath(new URL('../../dist/', import.meta.url));
const SOURCE = readFileSync(DIST + 'site-settings.js', 'utf8');

/** <a data-hotline href="tel:02873023456"><svg/>[prefix]028 7302 3456</a> tối giản: chỉ những gì script dùng. */
function hotlineLink(prefix) {
  const icon = { nodeType: 1, firstChild: null, nextSibling: null };
  const text = { nodeType: 3, nodeValue: `\n  ${prefix}028 7302 3456\n`, firstChild: null, nextSibling: null };
  icon.nextSibling = text;
  const attrs = { href: 'tel:02873023456' };
  return {
    nodeType: 1,
    firstChild: icon,
    nextSibling: null,
    attrs,
    setAttribute(name, value) { attrs[name] = value; },
    get text() { return text.nodeValue.trim(); },
  };
}

function run(fetch, stored = null) {
  const links = [hotlineLink('Hotline: '), hotlineLink('')];
  const storage = new Map(stored ? [['asteria.hotline', stored]] : []);
  const document = { querySelectorAll: (selector) => (selector === 'a[data-hotline]' ? links : []) };
  const window = {
    document,
    location: { hostname: 'example.test' },
    sessionStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v) },
  };
  const calls = [];
  const spy = (url, init) => { calls.push(url); return fetch(url, init); };
  const context = vm.createContext({ window, document, fetch: spy, AbortController, setTimeout, clearTimeout });
  vm.runInContext(SOURCE, context, { filename: 'site-settings.js' });
  return window.ASTERIA_SETTINGS_READY.then((value) => ({ value, links, storage, calls, window }));
}

const ok = (body) => () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });

test('Hotline: số từ Cài đặt thay href và đúng chuỗi số, giữ chữ xung quanh', async () => {
  const { value, links, storage, calls, window } = await run(ok({ 'company.hotline': ' 1900 6868 ', 'company.email': null }));
  assert.equal(calls[0], '/api/v1/settings/public');
  assert.equal(value, '1900 6868');
  assert.equal(links[0].attrs.href, 'tel:19006868');
  assert.equal(links[0].text, 'Hotline: 1900 6868');
  assert.equal(links[1].text, '1900 6868');
  assert.equal(storage.get('asteria.hotline'), '1900 6868');
  assert.equal(window.asteriaHotline(), '1900 6868');
});

test('Hotline: API lỗi, mất mạng, chưa cấu hình hoặc giá trị không hợp lệ → giữ số tĩnh', async () => {
  const cases = [
    () => Promise.reject(new TypeError('offline')),
    () => Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({}) }),
    ok({ 'company.hotline': null }),
    ok({ 'company.hotline': 'javascript:alert(1)' }),
    ok({ 'company.hotline': '12 34' }),
    ok(null),
  ];
  for (const fetch of cases) {
    const { value, links } = await run(fetch);
    assert.equal(value, '028 7302 3456');
    assert.equal(links[0].attrs.href, 'tel:02873023456');
    assert.equal(links[0].text, 'Hotline: 028 7302 3456');
  }
});

test('Hotline: số đã lưu trong phiên hiện ngay, API lỗi vẫn giữ số đó', async () => {
  const { value, links } = await run(() => Promise.reject(new TypeError('offline')), '+84 28 7300 0000');
  assert.equal(value, '+84 28 7300 0000');
  assert.equal(links[1].attrs.href, 'tel:+842873000000');
});
