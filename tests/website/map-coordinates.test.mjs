// Regression test cho lỗi bản đồ "Invalid LatLng object: (NaN, NaN)" (Phase 1.1).
// Chạy: node --test tests/website/
// - isValidLatLng: chặn toạ độ null / undefined / chuỗi / NaN / ngoài phạm vi trước khi tạo ghim.
// - Dữ liệu tĩnh dự phòng (dist/district-data.js, dist/catalog-data.js): mọi tin có toạ độ hợp lệ,
//   nằm trong Việt Nam và đúng thứ tự (lat, lng).
// - Ánh xạ từ API (dist/catalog-api.js): tin không có map cho ra toạ độ null (không phải NaN, không bịa).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const dist = (file) => new URL(`../../dist/${file}`, import.meta.url);
const { isValidLatLng } = require('../../dist/map-cluster.js');

// Khung Việt Nam (kể cả biển gần bờ): phát hiện toạ độ đảo ngược lat/lng (106, 10) hoặc lệch hẳn ra ngoài.
const inVietnam = (lat, lng) => lat >= 8 && lat <= 24 && lng >= 102 && lng <= 110;

test('isValidLatLng chỉ nhận cặp số hữu hạn trong phạm vi', () => {
  assert.equal(isValidLatLng(10.7769, 106.7009), true);
  assert.equal(isValidLatLng(0, 0), true);
  assert.equal(isValidLatLng(-90, 180), true);
  for (const [lat, lng] of [
    [null, null], [undefined, undefined], [null, 106.7], [10.7, undefined],
    ['', ''], ['10.7', '106.7'], [NaN, NaN], [NaN, 106.7], [Infinity, 106.7],
    [10.7, -Infinity], [91, 106.7], [-91, 0], [10.7, 181], [10.7, -181], [{}, []],
  ]) {
    assert.equal(isValidLatLng(lat, lng), false, `phải từ chối (${String(lat)}, ${String(lng)})`);
  }
});

test('Dữ liệu tĩnh trang quận: mọi tin có toạ độ hợp lệ trong Việt Nam', () => {
  const context = vm.createContext({});
  vm.runInContext(`${readFileSync(dist('district-data.js'), 'utf8')}\n;this.__api = { DISTRICT_DATA, generateDistrictListings };`, context);
  const { DISTRICT_DATA, generateDistrictListings } = context.__api;
  const keys = Object.keys(DISTRICT_DATA);
  assert.ok(keys.length >= 4, 'thiếu dữ liệu quận');
  let count = 0;
  for (const key of keys) {
    const [cLat, cLng] = DISTRICT_DATA[key].center;
    assert.ok(isValidLatLng(cLat, cLng) && inVietnam(cLat, cLng), `${key}: tâm bản đồ sai`);
    for (const item of generateDistrictListings(key)) {
      count++;
      assert.ok(isValidLatLng(item.lat, item.lng), `${key}/${item.id}: toạ độ không hợp lệ (${item.lat}, ${item.lng})`);
      assert.ok(inVietnam(item.lat, item.lng), `${key}/${item.id}: toạ độ ngoài Việt Nam hoặc đảo lat/lng`);
    }
  }
  assert.ok(count > 0);
});

test('Dữ liệu tĩnh trang danh mục: mọi tin có toạ độ hợp lệ trong Việt Nam', () => {
  const context = vm.createContext({ window: {} });
  vm.runInContext(readFileSync(dist('catalog-data.js'), 'utf8'), context);
  const catalog = context.window.ASTERIA_CATALOG;
  let count = 0;
  for (const [slug, entry] of Object.entries(catalog.bySlug)) {
    for (const item of entry.items) {
      count++;
      assert.ok(isValidLatLng(item.lat, item.lng), `${slug}/${item.id}: toạ độ không hợp lệ (${item.lat}, ${item.lng})`);
      assert.ok(inVietnam(item.lat, item.lng), `${slug}/${item.id}: toạ độ ngoài Việt Nam hoặc đảo lat/lng`);
    }
  }
  assert.ok(count > 0);
});

test('Ánh xạ tin từ API: có map → giữ đúng (lat, lng); không có map → null, bị bỏ qua khi đặt ghim', () => {
  const context = vm.createContext({ window: { location: { hostname: 'example.test', search: '' } } });
  vm.runInContext(readFileSync(dist('catalog-api.js'), 'utf8'), context);
  const { toCatalogItem } = context.window.AsteriaCatalogApi;
  const base = {
    slug: 'tin-1', code: 'A-1', transactionType: 'SALE', price: { amount: 5e9 }, area: 50,
    category: { slug: 'ban-nha-rieng', name: 'Bán nhà riêng', group: 'ban', groupLabel: 'Nhà đất bán' },
    title: 'Tin', publicAddress: 'Q1', photoUrls: [], locations: [],
  };
  const withMap = toCatalogItem({ ...base, map: { lat: 10.7731, lng: 106.7004 } }, null);
  assert.equal(withMap.lat, 10.7731);
  assert.equal(withMap.lng, 106.7004);
  assert.ok(isValidLatLng(withMap.lat, withMap.lng));
  const noMap = toCatalogItem({ ...base, map: null }, null);
  assert.equal(noMap.lat, null);
  assert.equal(noMap.lng, null);
  assert.equal(isValidLatLng(noMap.lat, noMap.lng), false);
});

test('Trang có bản đồ không gọi hiệu ứng bay / căn khung khi bản đồ đang ẩn', () => {
  const cluster = readFileSync(dist('map-cluster.js'), 'utf8');
  assert.match(cluster, /function isMapVisible\(map\)/);
  // Mọi lệnh flyToBounds / fitBounds trong module chỉ chạy ở nhánh đã kiểm tra bản đồ có kích thước.
  assert.match(cluster, /if \(isMapVisible\(map\)\) map\.flyToBounds/);
  assert.match(cluster, /if \(!isMapVisible\(map\)\) \{\s*if \(done\) done\(\);\s*return;\s*\}\s*var target/);
  assert.match(cluster, /if \(isMapVisible\(map\)\) \{\s*applyView\(bounds, zoom, intro\);/);
  for (const file of ['district.js', 'category.html']) {
    const source = readFileSync(dist(file), 'utf8');
    assert.match(source, /isValid\(item\.lat, item\.lng\)\)(\.map\(escItem\))?\.forEach\(item =>/, `${file}: phải lọc toạ độ trước khi tạo ghim`);
  }
});
