/*
 * Hotline trên website lấy từ phần Cài đặt của Admin (GET /settings/public → "company.hotline").
 * Trang hiện số tĩnh có sẵn trong HTML ngay; API lỗi, chậm (Render đang thức dậy), chưa cấu hình hoặc trả giá trị
 * không hợp lệ thì giữ nguyên số tĩnh. Số đã lấy được lưu trong sessionStorage để các lần mở trang sau hiện ngay.
 *
 * Phần tử cần cập nhật: <a data-hotline href="tel:...">…số…</a>. Chỉ thay href và đúng chuỗi số trong text,
 * không đổi biểu tượng hay chữ xung quanh. window.asteriaHotline() trả số đang dùng (cho thông báo lỗi của form).
 */
(function () {
  var TIMEOUT_MS = 8000;
  var STORAGE_KEY = 'asteria.hotline';
  var FALLBACK = '028 7302 3456';
  var VALID = /^[0-9 .+()-]{8,20}$/;
  var current = FALLBACK;

  function apiBase() {
    if (window.ASTERIA_API_BASE) return window.ASTERIA_API_BASE;
    var host = window.location && window.location.hostname;
    return host === '127.0.0.1' || host === 'localhost'
      ? 'http://127.0.0.1:4000/api/v1'
      : '/api/v1';
  }

  /** Giá trị hợp lệ (cùng quy tắc với API) và có ít nhất 8 chữ số; ngược lại trả null. */
  function normalize(value) {
    if (typeof value !== 'string') return null;
    var text = value.trim();
    if (!VALID.test(text) || text.replace(/\D/g, '').length < 8) return null;
    return text;
  }

  function telHref(display) {
    return 'tel:' + display.replace(/[^0-9+]/g, '');
  }

  function replaceText(node, from, to) {
    if (node.nodeType === 3) {
      if (node.nodeValue.indexOf(from) !== -1) node.nodeValue = node.nodeValue.split(from).join(to);
      return;
    }
    for (var child = node.firstChild; child; child = child.nextSibling) replaceText(child, from, to);
  }

  function apply(display) {
    if (!display || display === current) return;
    var links = document.querySelectorAll('a[data-hotline]');
    for (var i = 0; i < links.length; i += 1) {
      links[i].setAttribute('href', telHref(display));
      replaceText(links[i], current, display);
    }
    current = display;
  }

  function remember(display) {
    try { window.sessionStorage.setItem(STORAGE_KEY, display); } catch (e) { /* chế độ riêng tư: bỏ qua */ }
  }

  function recalled() {
    try { return normalize(window.sessionStorage.getItem(STORAGE_KEY)); } catch (e) { return null; }
  }

  window.asteriaHotline = function () { return current; };

  function load() {
    apply(recalled());
    if (typeof fetch !== 'function') return Promise.resolve(current);
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, TIMEOUT_MS) : null;
    return fetch(apiBase() + '/settings/public', {
      signal: controller ? controller.signal : undefined,
      headers: { accept: 'application/json' },
    })
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(function (settings) {
        var hotline = normalize(settings && settings['company.hotline']);
        if (hotline) {
          apply(hotline);
          remember(hotline);
        }
        return current;
      })
      .catch(function () { return current; })
      .then(function (value) {
        if (timer) clearTimeout(timer);
        return value;
      });
  }

  window.AsteriaSiteSettings = { normalize: normalize, telHref: telHref, apply: apply };
  window.ASTERIA_SETTINGS_READY = window.document && window.location ? load() : Promise.resolve(current);
})();
