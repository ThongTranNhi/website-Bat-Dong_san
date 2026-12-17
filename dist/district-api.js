/*
 * Lấy tin của trang quận từ API (GET /districts/:quận/listings) theo đúng định dạng mà
 * generateDistrictListings() trong district-data.js tạo ra, để district.js dùng y nguyên.
 * Trang hiện tin tĩnh ngay; API lỗi, chậm hoặc rỗng thì giữ nguyên tin tĩnh.
 */
(function () {
  var TIMEOUT_MS = 10000; // Database ở xa (vd. máy dev ↔ Supabase Tokyo) có thể cần vài giây cho nhiều trang dữ liệu.
  var PRICE_UNIT = 1e9; // giá trên trang quận tính bằng tỷ

  function apiBase() {
    if (window.ASTERIA_API_BASE) return window.ASTERIA_API_BASE;
    var host = window.location && window.location.hostname;
    return host === '127.0.0.1' || host === 'localhost'
      ? 'http://127.0.0.1:4000/api/v1'
      : '/api/v1';
  }

  /** Tin từ API → đúng các trường (và thứ tự trường) mà website đang dùng. */
  function toItem(view) {
    var price = view.price.amount == null ? 0 : view.price.amount / PRICE_UNIT;
    return {
      id: view.slug,
      code: view.code,
      title: view.title,
      projectName: view.projectName,
      type: view.type,
      address: view.address,
      price: price,
      priceM2: Math.round((price * 1000) / view.area),
      beds: view.bedrooms,
      baths: view.bathrooms,
      area: view.area,
      image: view.imageUrl,
      lat: view.map ? view.map.lat : null,
      lng: view.map ? view.map.lng : null,
      has3D: view.has3dTour,
      verified: view.isVerified,
      featured: view.isFeatured
    };
  }

  /** Vị trí bản đồ lưu 6 chữ số thập phân; so sánh theo cùng độ chính xác. */
  function normalized(items) {
    return JSON.stringify(items.map(function (item) {
      var copy = {};
      Object.keys(item).forEach(function (key) { copy[key] = item[key]; });
      if (typeof copy.lat === 'number') copy.lat = Number(copy.lat.toFixed(6));
      if (typeof copy.lng === 'number') copy.lng = Number(copy.lng.toFixed(6));
      return copy;
    }));
  }

  function sameListings(a, b) {
    return a.length === b.length && normalized(a) === normalized(b);
  }

  /**
   * Promise luôn resolve: danh sách tin từ API (có thể rỗng), hoặc null nếu API lỗi hoặc chậm.
   * Danh sách rỗng vẫn là kết quả đúng: không quay về dữ liệu tĩnh, vì tin tĩnh có thể đã bị ẩn / hết hạn / đã bán.
   */
  function load(district) {
    if (typeof fetch !== 'function') return Promise.resolve(null);
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () { if (controller) controller.abort(); }, TIMEOUT_MS);
    return fetch(apiBase() + '/districts/' + encodeURIComponent(district) + '/listings', {
      signal: controller && controller.signal,
      headers: { accept: 'application/json' }
    })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .then(function (body) {
        clearTimeout(timer);
        var items = (body && body.items) || [];
        return items.map(toItem);
      })
      .catch(function () {
        clearTimeout(timer);
        return null;
      });
  }

  window.AsteriaDistrictApi = { toItem: toItem, sameListings: sameListings, load: load };
})();
