/*
 * Liên kết "Đăng nhập" / "Đăng ký" trên header sang ứng dụng tài khoản (apps/web, Next.js).
 * Production: Nginx chuyển mọi đường dẫn không phải /api tới apps/web, nên giữ nguyên "/dang-nhap", "/dang-ky" cùng domain.
 * Máy phát triển: website tĩnh chạy cổng 4173, apps/web chạy cổng 3000 nên đổi sang http://localhost:3000.
 */
(function () {
  var host = window.location.hostname;
  if (host !== '127.0.0.1' && host !== 'localhost') return;
  if (window.location.port === '3000') return;
  var links = document.querySelectorAll('a[data-auth-link]');
  for (var i = 0; i < links.length; i += 1) {
    links[i].href = 'http://localhost:3000' + links[i].getAttribute('href');
  }
})();
