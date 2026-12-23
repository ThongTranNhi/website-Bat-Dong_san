// Regression (Phase 1.1): chuỗi từ API (tiêu đề, mô tả... do thành viên nhập) phải được escape trước khi ghép
// vào HTML bằng innerHTML / bindPopup, để tin đăng không chạy được script trên website công khai (stored XSS).
// Chạy: pnpm test:website
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const DIST = fileURLToPath(new URL('../../dist/', import.meta.url));
const source = (file) => readFileSync(DIST + file, 'utf8').replace(/\r\n/g, '\n');
const PAYLOAD = `<img src=x onerror="alert('xss')">\``;

/** Lấy đoạn khai báo escapeHtml / escItem trong một file và chạy riêng. */
function loadHelpers(file) {
  const text = source(file);
  const start = text.indexOf('const escapeHtml');
  assert.ok(start >= 0, `${file} phải có escapeHtml`);
  const itemStart = text.indexOf('const escItem', start);
  const end = itemStart >= 0 ? text.indexOf('};', itemStart) + 2 : text.indexOf('\n', start);
  const context = vm.createContext({});
  vm.runInContext(`${text.slice(start, end)}\nthis.escapeHtml = escapeHtml;${itemStart >= 0 ? ' this.escItem = escItem;' : ''}`, context);
  return context;
}

test('escapeHtml vô hiệu thẻ, thuộc tính và dấu nháy', () => {
  for (const file of ['category.html', 'district.js', 'app.js']) {
    const { escapeHtml } = loadHelpers(file);
    const escaped = escapeHtml(PAYLOAD);
    assert.doesNotMatch(escaped, /[<>"'`]/, file);
    assert.equal(escaped, '&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt;&#96;', file);
    assert.equal(escapeHtml('Căn hộ 2PN & sân vườn'), 'Căn hộ 2PN &amp; sân vườn', file);
  }
});

test('escItem escape mọi chuỗi lồng nhau, giữ nguyên số và boolean', () => {
  for (const file of ['category.html', 'district.js']) {
    const { escItem } = loadHelpers(file);
    const item = escItem({ id: 'tin-1', title: PAYLOAD, price: 5.5, verified: true, gallery: [PAYLOAD], advisor: { name: PAYLOAD, phone: '0909 000 000' } });
    assert.equal(item.id, 'tin-1');
    assert.equal(item.price, 5.5);
    assert.equal(item.verified, true);
    for (const value of [item.title, item.gallery[0], item.advisor.name]) assert.doesNotMatch(value, /[<>"']/, file);
    assert.equal(item.advisor.phone, '0909 000 000');
  }
});

test('Mọi chỗ dựng HTML từ tin đi qua escItem / escapeHtml', () => {
  const category = source('category.html');
  assert.match(category, /items\.filter\(item => isValid\(item\.lat, item\.lng\)\)\.map\(escItem\)\.forEach\(item => \{/);
  assert.match(category, /feedEl\.innerHTML = filtered\.map\(escItem\)\.map\(item => \{/);

  const district = source('district.js');
  assert.match(district, /catalogGrid\.innerHTML = pageItems\.map\(escItem\)\.map\(item => `/);
  assert.match(district, /pageItems\.filter\(item => isValid\(item\.lat, item\.lng\)\)\.map\(escItem\)\.forEach\(item => \{/);

  const app = source('app.js');
  assert.match(app, /prop\.desc\.map\(p => '<p>' \+ escapeHtml\(p\) \+ '<\/p>'\)/);
  assert.match(app, /<\/svg> ' \+ escapeHtml\(a\) \+ '<\/div>'/);
  assert.match(app, /'"><img src="' \+ escapeHtml\(p\) \+ '"/);
});

test('Popup chi tiết trang danh mục gán bằng textContent (nhận item gốc, không escape hai lần)', () => {
  const category = source('category.html');
  assert.match(category, /getElementById\('modal-title'\)\.textContent = item\.title;/);
  assert.match(category, /getElementById\('modal-desc'\)\.textContent = item\.description;/);
});
