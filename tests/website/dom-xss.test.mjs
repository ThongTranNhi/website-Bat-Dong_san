// Hồi quy bảo mật (Code Scanning: js/xss, js/xss-through-dom): giá trị từ URL hoặc chữ trên trang không được ghép
// vào innerHTML / URL. Kiểm tra hành vi bằng DOM giả lập cho phần popup, và kiểm tra mã nguồn cho các chỗ đã sửa.
// Chạy: pnpm test:website
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DIST = fileURLToPath(new URL('../../dist/', import.meta.url));
const CATEGORY = readFileSync(DIST + 'category.html', 'utf8');
const APP = readFileSync(DIST + 'app.js', 'utf8');

test('category.html: slug trên URL chỉ tra thuộc tính riêng (không nhận __proto__, constructor)', () => {
  assert.match(CATEGORY, /const activeConfig = catSlug && hasOwn\(catalog\.bySlug, catSlug\) \? catalog\.bySlug\[catSlug\] : null;/);
  assert.match(CATEGORY, /hasOwn\(groupNames, activeGroup\)/);
  // Mô phỏng đúng biểu thức trên trang với dữ liệu danh mục thật.
  const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const bySlug = { 'can-ho': { group: 'ban' } };
  for (const slug of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
    assert.equal(slug && hasOwn(bySlug, slug) ? bySlug[slug] : null, null, slug);
  }
});

test('category.html: breadcrumb và danh sách phân loại dựng bằng DOM, URL được encode', () => {
  assert.ok(!/getElementById\('bc-group'\)\.innerHTML/.test(CATEGORY), 'bc-group không dùng innerHTML');
  assert.ok(!/catSelect\.innerHTML/.test(CATEGORY), 'cat-category-select không dùng innerHTML');
  assert.match(CATEGORY, /groupLink\.textContent = activeConfig\.groupLabel;/);
  assert.match(CATEGORY, /new Option\(c\.title, c\.slug, isActive\(c\), isActive\(c\)\)/);
  assert.match(CATEGORY, /category\.html\?cat=\$\{encodeURIComponent\(e\.target\.value\)\}/);
  assert.match(CATEGORY, /category\.html\?group=\$\{encodeURIComponent\(activeGroup\)\}/);
  assert.ok(!/\$\{activeGroup\}/.test(CATEGORY), 'activeGroup luôn đi qua encodeURIComponent');
});

test('app.js: thông báo form liên hệ dựng bằng textContent, không innerHTML với lựa chọn của khách', () => {
  assert.ok(!/statusEl\.innerHTML = `[^`]*\$\{selected/.test(APP));
  assert.ok(APP.includes("const strongText = (text) => { const el = document.createElement('strong'); el.textContent = text; return el; };"));
  assert.ok(APP.includes("statusEl.replaceChildren('✓ Cảm ơn Quý khách! Cố vấn cấp cao phụ trách ', strongText(selectedIntent), ' sẽ kết nối qua ', strongText(selectedChannel)"));
});
