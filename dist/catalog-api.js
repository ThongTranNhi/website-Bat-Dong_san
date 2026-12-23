/*
 * Lấy tin của trang danh mục từ API và dựng lại đúng định dạng item của catalog-data.js.
 * Không đổi giao diện hay nội dung: danh mục, thứ tự và cách hiển thị vẫn do catalog-data.js
 * và category.html quyết định. Chỉ khi API lỗi hoặc chậm trang mới giữ dữ liệu tĩnh; API trả lời thành công
 * (kể cả 0 tin) thì API là nguồn đúng: tin đã ẩn, hết hạn hoặc đã bán không được hiện lại từ dữ liệu tĩnh.
 *
 * window.ASTERIA_CATALOG_READY: Promise luôn resolve (không bao giờ reject).
 */
(function () {
  var TIMEOUT_MS = 10000; // Database ở xa (vd. máy dev ↔ Supabase Tokyo) có thể cần vài giây cho nhiều trang dữ liệu.
  var PAGE_SIZE = 50;
  var SALE_UNIT = 1e9;
  var RENT_UNIT = 1e6;

  function apiBase() {
    if (window.ASTERIA_API_BASE) return window.ASTERIA_API_BASE;
    var host = window.location && window.location.hostname;
    return host === '127.0.0.1' || host === 'localhost'
      ? 'http://127.0.0.1:4000/api/v1'
      : '/api/v1';
  }

  /** Một tin từ API (GET /listings) → item giống hệt item tĩnh của catalog-data.js. */
  function toCatalogItem(listing, config) {
    var isRent = listing.transactionType === 'RENT';
    var unit = config && config.unitPrice ? config.unitPrice : (isRent ? 'triệu/tháng' : 'tỷ');
    var amount = listing.price && listing.price.amount;
    var priceNum = amount == null ? 0 : amount / (isRent ? RENT_UNIT : SALE_UNIT);
    var areaNum = listing.area;
    var photos = listing.photoUrls || [];
    var locations = listing.locations || [];
    var district = locations.length ? locations[locations.length - 1].name : '';
    var advisor = listing.advisor || { name: '', phone: '', title: '' };
    var perSqm = areaNum ? Math.round((priceNum * 1000) / areaNum) : 0;
    return {
      id: listing.slug,
      code: listing.code,
      categorySlug: listing.category.slug,
      categoryTitle: listing.category.name,
      group: listing.category.group,
      groupLabel: listing.category.groupLabel,
      title: listing.title,
      project: listing.projectName,
      location: listing.publicAddress,
      district: district,
      lat: listing.map ? listing.map.lat : null,
      lng: listing.map ? listing.map.lng : null,
      priceNum: priceNum,
      priceDisplay: priceNum + ' ' + unit,
      pricePerSqm: '~' + perSqm + (isRent ? ' nghìn/m²' : ' tr/m²'),
      isRent: isRent,
      areaNum: areaNum,
      areaDisplay: areaNum + ' m²',
      specs: listing.highlights,
      badge: listing.badge,
      verified: listing.isVerified,
      photo: photos[0],
      gallery: photos.slice(),
      advisor: { name: advisor.name, phone: advisor.phone, role: advisor.title },
      legal: listing.legalNote,
      description: listing.description
    };
  }

  function fetchPage(query, page, signal) {
    var url = apiBase() + '/listings?' + query + '&sort=newest&pageSize=' + PAGE_SIZE + '&page=' + page;
    return fetch(url, { signal: signal, headers: { accept: 'application/json' } }).then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    });
  }

  /** Lấy mọi trang của một truy vấn, giữ thứ tự của API. */
  function fetchAll(query, signal) {
    return fetchPage(query, 1, signal).then(function (first) {
      var rest = [];
      for (var page = 2; page <= first.totalPages; page++) rest.push(fetchPage(query, page, signal));
      return Promise.all(rest).then(function (pages) {
        return pages.reduce(function (all, p) { return all.concat(p.items); }, first.items.slice());
      });
    });
  }

  function load(catalog) {
    var params = new URLSearchParams(window.location.search);
    var catSlug = params.get('cat');
    var activeConfig = catSlug ? catalog.bySlug[catSlug] : null;
    var group = activeConfig ? activeConfig.group : (params.get('group') || 'ban');
    var query = activeConfig
      ? 'category=' + encodeURIComponent(activeConfig.slug)
      : 'group=' + encodeURIComponent(group);
    var slugs = activeConfig
      ? [activeConfig.slug]
      : catalog.configs.filter(function (c) { return c.group === group; }).map(function (c) { return c.slug; });
    if (!slugs.length || typeof fetch !== 'function') return Promise.resolve();

    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () { if (controller) controller.abort(); }, TIMEOUT_MS);

    return fetchAll(query, controller && controller.signal)
      .then(function (listings) {
        var bySlug = {};
        listings.forEach(function (listing) {
          var config = catalog.bySlug[listing.category.slug];
          if (!config) return; // danh mục website không có: bỏ qua, không tự thêm danh mục.
          (bySlug[config.slug] = bySlug[config.slug] || []).push(toCatalogItem(listing, config));
        });
        // Kể cả khi API trả 0 tin: không quay về dữ liệu tĩnh, vì tin tĩnh có thể đã bị ẩn / hết hạn / đã bán.
        slugs.forEach(function (slug) {
          catalog.bySlug[slug].items = bySlug[slug] || [];
        });
        catalog.source = 'api';
      })
      .catch(function () {
        catalog.source = 'static';
      })
      .then(function () { clearTimeout(timer); });
  }

  window.AsteriaCatalogApi = { toCatalogItem: toCatalogItem };
  var catalog = window.ASTERIA_CATALOG;
  window.ASTERIA_CATALOG_READY = catalog && window.location ? load(catalog) : Promise.resolve();
})();
