// Regression (Phase 1.1): dữ liệu tĩnh chỉ là dự phòng khi API lỗi hoặc chậm. API trả lời thành công, kể cả
// 0 tin, thì website chỉ hiện đúng những gì API trả: tin đã ẩn, hết hạn hoặc đã bán không được hiện lại
// từ dữ liệu tĩnh. Chạy: pnpm test:website
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const DIST = fileURLToPath(new URL('../../dist/', import.meta.url));
const source = (file) => readFileSync(DIST + file, 'utf8');

const ok = (body) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
const down = () => Promise.reject(new TypeError('Failed to fetch'));
const httpError = () => Promise.resolve({ ok: false, status: 503, json: () => Promise.resolve({}) });

function run(files, { fetch, search = '', document } = {}) {
  const window = { location: { hostname: 'example.test', search } };
  const context = vm.createContext({
    window,
    document,
    fetch,
    URLSearchParams,
    AbortController,
    setTimeout,
    clearTimeout,
    console,
  });
  for (const file of files) vm.runInContext(source(file), context, { filename: file });
  return window;
}

/** Danh mục tĩnh nhỏ thay cho catalog-data.js: chỉ cần cấu trúc configs / bySlug. */
const CATALOG_SETUP = `window.ASTERIA_CATALOG = {
  configs: [{ slug: 'can-ho', group: 'ban' }, { slug: 'nha-pho', group: 'ban' }],
  bySlug: {
    'can-ho': { slug: 'can-ho', group: 'ban', items: [{ id: 'static-1' }] },
    'nha-pho': { slug: 'nha-pho', group: 'ban', items: [{ id: 'static-2' }] }
  }
};`;

function runCatalog(fetch) {
  const window = { location: { hostname: 'example.test', search: '?group=ban' } };
  const context = vm.createContext({ window, fetch, URLSearchParams, AbortController, setTimeout, clearTimeout });
  vm.runInContext(CATALOG_SETUP, context);
  vm.runInContext(source('catalog-api.js'), context, { filename: 'catalog-api.js' });
  return window.ASTERIA_CATALOG_READY.then(() => window.ASTERIA_CATALOG);
}

test('Trang danh mục: API trả 0 tin → không hiện lại tin tĩnh', async () => {
  const catalog = await runCatalog(() => ok({ items: [], totalItems: 0, totalPages: 1, page: 1 }));
  assert.equal(catalog.source, 'api');
  assert.deepEqual([...catalog.bySlug['can-ho'].items], []);
  assert.deepEqual([...catalog.bySlug['nha-pho'].items], []);
});

test('Trang danh mục: API mất kết nối hoặc lỗi 5xx → giữ dữ liệu tĩnh dự phòng', async () => {
  for (const fetch of [down, httpError]) {
    const catalog = await runCatalog(fetch);
    assert.equal(catalog.source, 'static');
    assert.equal(catalog.bySlug['can-ho'].items[0].id, 'static-1');
    assert.equal(catalog.bySlug['nha-pho'].items[0].id, 'static-2');
  }
});

test('Trang quận: API trả 0 tin → danh sách rỗng (không phải null); API lỗi → null để giữ dữ liệu tĩnh', async () => {
  const empty = run(['district-api.js'], { fetch: () => ok({ items: [] }) });
  assert.deepEqual([...(await empty.AsteriaDistrictApi.load('quan-1'))], []);

  for (const fetch of [down, httpError]) {
    const failing = run(['district-api.js'], { fetch });
    assert.equal(await failing.AsteriaDistrictApi.load('quan-1'), null);
  }
});

test('Trang quận: danh sách rỗng từ API thay thế dữ liệu tĩnh (district.js chỉ bỏ qua khi null)', () => {
  assert.match(source('district.js'), /if \(!items \|\| window\.AsteriaDistrictApi\.sameListings\(items, allListings\)\) return;/);
});

/** DOM tối thiểu: các thẻ có data-prop-id mà projects-api.js tìm và ẩn. */
function fakeDocument(cards) {
  const elements = cards.map(([cls, id]) => ({
    cls,
    id,
    hidden: false,
    style: {},
    getAttribute: (name) => (name === 'data-prop-id' ? id : null),
  }));
  return {
    elements,
    querySelectorAll: (selector) => elements.filter((el) => selector === `.${el.cls}[data-prop-id]`),
    // applyCard cần nhiều phần tử con; trả null để chỉ kiểm phần ẩn thẻ, không kiểm cách vẽ thẻ.
    querySelector: () => null,
  };
}

test('Trang chủ: thẻ dự án / tin "Độc quyền" không còn trên API bị ẩn và gỡ khỏi PROPERTIES_DB', async () => {
  const document = fakeDocument([
    ['project-card', 'du-an-con'],
    ['project-card', 'du-an-da-an'],
    ['verified-card', 'tin-con'],
    ['verified-card', 'tin-da-ban'],
  ]);
  const fetch = (url) =>
    url.includes('/projects')
      ? ok({ projects: [] })
      : ok({ items: [] });
  const window = run(['projects-api.js'], { fetch, document });
  const db = { 'du-an-con': {}, 'du-an-da-an': {}, 'tin-con': {}, 'tin-da-ban': {} };
  const result = await window.AsteriaProjectsApi.attach(db);

  assert.deepEqual({ ...result }, { projects: 'api', showcase: 'api' });
  assert.ok(document.elements.every((el) => el.hidden && el.style.display === 'none'));
  assert.deepEqual(Object.keys(db), []);
});

test('Trang chủ: API lỗi → giữ nguyên thẻ tĩnh và PROPERTIES_DB', async () => {
  for (const fetch of [down, httpError]) {
    const document = fakeDocument([['project-card', 'du-an-1'], ['verified-card', 'tin-1']]);
    const window = run(['projects-api.js'], { fetch, document });
    const db = { 'du-an-1': {}, 'tin-1': {} };
    const result = await window.AsteriaProjectsApi.attach(db);

    assert.deepEqual({ ...result }, { projects: 'static', showcase: 'static' });
    assert.ok(document.elements.every((el) => !el.hidden && el.style.display === undefined));
    assert.deepEqual(Object.keys(db).sort(), ['du-an-1', 'tin-1']);
  }
});
