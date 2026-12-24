/*
 * "Báo cáo tin này" trong popup chi tiết của trang danh mục → POST /listings/:slug/reports (không cần đăng nhập).
 * Chỉ hiện với tin lấy từ API (tin tĩnh dự phòng không có trong hệ thống). Báo cáo được xử lý ở Admin → "Báo cáo vi phạm".
 * API luôn trả cùng một câu trả lời (không cho biết đã có báo cáo trùng) và giới hạn tần suất theo IP.
 * Không gửi hay hiển thị thông tin liên hệ nào; nội dung người dùng nhập chỉ được đặt bằng textContent / value.
 */
(function () {
  var TIMEOUT_MS = 10000;
  var SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
  var REASONS = ['FAKE_LISTING', 'WRONG_INFORMATION', 'ALREADY_SOLD', 'SCAM', 'SPAM', 'OTHER'];
  var MESSAGES = {
    ok: 'Cảm ơn bạn đã báo cáo. Doanh nghiệp sẽ kiểm tra tin đăng này.',
    reason: 'Vui lòng chọn lý do báo cáo.',
    invalid: 'Nội dung chưa hợp lệ. Vui lòng kiểm tra lại (tối đa 1000 ký tự).',
    notFound: 'Tin này không còn hiển thị nên không thể báo cáo.',
    rateLimited: 'Bạn đã gửi nhiều báo cáo. Vui lòng thử lại sau ít phút.',
    busy: 'Hệ thống đang bận. Vui lòng thử lại sau.',
    network: 'Không kết nối được máy chủ. Vui lòng thử lại sau.',
  };

  function apiBase() {
    if (window.ASTERIA_API_BASE) return window.ASTERIA_API_BASE;
    var host = window.location && window.location.hostname;
    return host === '127.0.0.1' || host === 'localhost'
      ? 'http://127.0.0.1:4000/api/v1'
      : '/api/v1';
  }

  /** Tin báo cáo được: danh mục đang hiển thị dữ liệu từ API và mã tin (slug) hợp lệ. */
  function reportable(item, catalog) {
    return Boolean(catalog && catalog.source === 'api' && item && typeof item.id === 'string' && SLUG.test(item.id));
  }

  /** Gửi báo cáo; luôn resolve { ok, message } (không reject). */
  function send(slug, input, fetchImpl) {
    var doFetch = fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!SLUG.test(String(slug))) return Promise.resolve({ ok: false, message: MESSAGES.notFound });
    if (REASONS.indexOf(input.reason) === -1) return Promise.resolve({ ok: false, message: MESSAGES.reason });
    if (!doFetch) return Promise.resolve({ ok: false, message: MESSAGES.network });
    var detail = typeof input.detail === 'string' ? input.detail.trim() : '';
    if (detail.length > 1000) return Promise.resolve({ ok: false, message: MESSAGES.invalid });
    var body = { reason: input.reason };
    if (detail) body.detail = detail;
    if (input.website) body.website = String(input.website).slice(0, 200);

    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, TIMEOUT_MS) : null;
    return doFetch(apiBase() + '/listings/' + encodeURIComponent(slug) + '/reports', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(body),
      signal: controller ? controller.signal : undefined,
    })
      .then(function (response) {
        if (response.status === 202 || response.ok) return { ok: true, message: MESSAGES.ok };
        if (response.status === 404) return { ok: false, message: MESSAGES.notFound };
        if (response.status === 429) return { ok: false, message: MESSAGES.rateLimited };
        if (response.status === 400) return { ok: false, message: MESSAGES.invalid };
        if (response.status === 403) {
          // Ví dụ: bản Preview chỉ đọc trả lời kèm lý do.
          return response.json().then(
            function (data) { return { ok: false, message: data && typeof data.message === 'string' ? data.message : MESSAGES.busy }; },
            function () { return { ok: false, message: MESSAGES.busy }; },
          );
        }
        return { ok: false, message: MESSAGES.busy };
      })
      .catch(function () { return { ok: false, message: MESSAGES.network }; })
      .then(function (result) {
        if (timer) clearTimeout(timer);
        return result;
      });
  }

  var slug = null;
  var root = document.getElementById('modal-report');
  var toggle = document.getElementById('modal-report-toggle');
  var form = document.getElementById('modal-report-form');
  var status = document.getElementById('modal-report-status');
  var submit = document.getElementById('modal-report-submit');
  var cancel = document.getElementById('modal-report-cancel');

  function setStatus(text, tone) {
    if (!status) return;
    status.textContent = text || '';
    status.className = 'cat-modal-report-status' + (tone ? ' is-' + tone : '');
  }

  function close() {
    if (!form || !toggle) return;
    form.hidden = true;
    form.reset();
    toggle.setAttribute('aria-expanded', 'false');
    if (submit) submit.disabled = false;
    setStatus('');
  }

  function bind(item) {
    slug = reportable(item, window.ASTERIA_CATALOG) ? item.id : null;
    close();
    if (root) root.hidden = !slug;
  }

  if (root && toggle && form) {
    toggle.addEventListener('click', function () {
      var opening = form.hidden;
      if (!opening) return close();
      form.hidden = false;
      toggle.setAttribute('aria-expanded', 'true');
      var select = form.querySelector('select[name="reason"]');
      if (select) select.focus();
    });
    if (cancel) cancel.addEventListener('click', close);
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (!slug || (submit && submit.disabled)) return;
      var input = {
        reason: form.elements.reason.value,
        detail: form.elements.detail.value,
        website: form.elements.website.value,
      };
      if (REASONS.indexOf(input.reason) === -1) return setStatus(MESSAGES.reason, 'error');
      if (submit) submit.disabled = true;
      setStatus('Đang gửi…');
      var sentFor = slug;
      send(sentFor, input).then(function (result) {
        if (sentFor !== slug) return; // popup đã chuyển sang tin khác
        setStatus(result.message, result.ok ? 'ok' : 'error');
        if (result.ok) {
          form.elements.reason.value = '';
          form.elements.detail.value = '';
        }
        if (submit) submit.disabled = result.ok;
      });
    });
  }

  window.AsteriaListingReport = { bind: bind, send: send, reportable: reportable };
})();
