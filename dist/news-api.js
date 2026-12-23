/*
 * Bài viết doanh nghiệp đăng qua Admin (GET /content/articles) được thêm lên đầu danh sách tin tĩnh của news-data.js.
 * Không đổi giao diện: trang news.html vẫn hiển thị dữ liệu tĩnh ngay, rồi vẽ lại khi API trả về.
 * API lỗi, chậm hoặc chưa có bài: giữ nguyên dữ liệu tĩnh.
 *
 * news.html chèn các trường vào HTML (innerHTML), nên mọi chữ từ API được escape tại đây; bản chữ gốc
 * (để gán textContent trong hộp đọc bài) nằm ở `_plain`.
 *
 * window.ASTERIA_NEWS_READY: Promise<number> — số bài đã thêm (0 nếu lỗi). Không bao giờ reject.
 */
(function () {
  var TIMEOUT_MS = 6000;
  var FALLBACK_IMAGE = 'assets/cat-apartment.jpg';

  function apiBase() {
    if (window.ASTERIA_API_BASE) return window.ASTERIA_API_BASE;
    var host = window.location && window.location.hostname;
    return host === '127.0.0.1' || host === 'localhost' ? 'http://127.0.0.1:4000/api/v1' : '/api/v1';
  }

  function escapeHtml(text) {
    return String(text == null ? '' : text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /** Chỉ nhận ảnh https hoặc đường dẫn nội bộ (API cũng kiểm tra); còn lại dùng ảnh mặc định. */
  function safeImage(url) {
    return typeof url === 'string' && /^(https:\/\/|\/(?!\/))[^\s"'<>]+$/.test(url) ? url : FALLBACK_IMAGE;
  }

  function formatTime(iso) {
    var date = new Date(iso);
    if (isNaN(date.getTime())) return '';
    var parts = new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Ho_Chi_Minh',
    }).formatToParts(date);
    var get = function (type) {
      var part = parts.find(function (p) { return p.type === type; });
      return part ? part.value : '';
    };
    return get('day') + '/' + get('month') + '/' + get('year') + ' | ' + get('hour') + ':' + get('minute');
  }

  function toNewsItem(article) {
    var paragraphs = String(article.body || '')
      .split(/\n\s*\n/)
      .map(function (p) { return p.trim(); })
      .filter(Boolean);
    var words = String(article.body || '').split(/\s+/).length;
    var image = safeImage(article.coverUrl);
    var plain = { title: article.title, summary: article.summary || '', category: article.category };
    return {
      id: 'api-' + article.slug,
      title: escapeHtml(article.title),
      badge: 'ASTERIA',
      category: escapeHtml(article.category),
      summary: escapeHtml(article.summary || ''),
      content: paragraphs.map(escapeHtml),
      image: image,
      gallery: [image],
      publishedAt: formatTime(article.publishedAt),
      readTime: Math.max(1, Math.round(words / 220)) + ' phút đọc',
      views: 0,
      partnerSource: 'Asteria Property',
      sourceUrl: null,
      _plain: plain,
    };
  }

  function fetchJson(url) {
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () { if (controller) controller.abort(); }, TIMEOUT_MS);
    return fetch(url, { credentials: 'omit', signal: controller ? controller.signal : undefined })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .finally(function () { clearTimeout(timer); });
  }

  window.ASTERIA_NEWS_DATA = window.ASTERIA_NEWS_DATA || [];
  window.ASTERIA_NEWS_READY = fetchJson(apiBase() + '/content/articles?pageSize=20')
    .then(function (page) {
      var items = (page && Array.isArray(page.items) ? page.items : []).filter(function (a) {
        return a && typeof a.slug === 'string' && typeof a.title === 'string';
      });
      var list = window.ASTERIA_NEWS_DATA;
      var known = {};
      list.forEach(function (item) { known[item.id] = true; });
      var added = items.map(toNewsItem).filter(function (item) { return !known[item.id]; });
      Array.prototype.unshift.apply(list, added);
      return added.length;
    })
    .catch(function () { return 0; });
})();
