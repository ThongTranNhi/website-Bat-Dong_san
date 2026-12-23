// Bài viết doanh nghiệp đăng qua Admin: thêm lên đầu tin tĩnh, mọi chữ từ API được escape trước khi trang chèn
// vào HTML; API lỗi thì giữ nguyên dữ liệu tĩnh. Chạy: pnpm test:website
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const DIST = fileURLToPath(new URL('../../dist/', import.meta.url));
const SOURCE = readFileSync(DIST + 'news-api.js', 'utf8');

function run(fetch) {
  const window = { location: { hostname: 'example.test' }, ASTERIA_NEWS_DATA: [{ id: '24h-1', title: 'Tin tĩnh' }] };
  const context = vm.createContext({ window, fetch, AbortController, setTimeout, clearTimeout, Intl });
  vm.runInContext(SOURCE, context, { filename: 'news-api.js' });
  return window.ASTERIA_NEWS_READY.then((added) => ({ added, list: window.ASTERIA_NEWS_DATA }));
}

const ARTICLE = {
  slug: 'thi-truong-q7',
  title: 'Giá <img src=x onerror=alert(1)> & "nhà"',
  summary: '<script>alert(1)</script>',
  body: 'Đoạn một <b>đậm</b>.\n\nĐoạn hai.',
  category: 'Thị trường',
  coverUrl: 'javascript:alert(1)',
  publishedAt: '2026-12-24T02:30:00.000Z',
};

test('Tin tức: bài từ API lên đầu, chữ được escape, ảnh không an toàn bị thay', async () => {
  const { added, list } = await run(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ items: [ARTICLE] }) }));
  assert.equal(added, 1);
  assert.equal(list.length, 2);
  const item = list[0];
  assert.equal(item.id, 'api-thi-truong-q7');
  assert.equal(item.title, 'Giá &lt;img src=x onerror=alert(1)&gt; &amp; &quot;nhà&quot;');
  assert.equal(item.summary, '&lt;script&gt;alert(1)&lt;/script&gt;');
  assert.deepEqual([...item.content], ['Đoạn một &lt;b&gt;đậm&lt;/b&gt;.', 'Đoạn hai.']);
  assert.equal(item.image, 'assets/cat-apartment.jpg');
  assert.equal(item._plain.title, ARTICLE.title);
  assert.equal(item.publishedAt, '24/12/2026 | 09:30');
  assert.equal(list[1].id, '24h-1');
});

test('Tin tức: API lỗi hoặc mất mạng → giữ nguyên tin tĩnh', async () => {
  for (const fetch of [() => Promise.reject(new TypeError('offline')), () => Promise.resolve({ ok: false, status: 503, json: () => Promise.resolve({}) })]) {
    const { added, list } = await run(fetch);
    assert.equal(added, 0);
    assert.deepEqual(list.map((item) => item.id), ['24h-1']);
  }
});
