// Kiểm tra liên kết nội bộ: duyệt từ trang chủ, theo mọi href/src cùng origin (trang tĩnh dist/ và trang apps/web),
// báo các đường dẫn trả lỗi (>= 400). Cần web đang chạy (mặc định http://localhost:3000, đã cấu hình STATIC_SITE_ORIGIN).
// Dùng: node tests/website/link-check.mjs [baseUrl]   — thoát mã 1 nếu có liên kết chết.
const base = new URL(process.argv[2] ?? 'http://localhost:3000');
// Trang cần đăng nhập vẫn phải trả 200 (khung trang); bắt đầu thêm từ các trang không có liên kết từ trang chủ.
const seeds = ['/', '/dang-nhap', '/dang-ky', '/quen-mat-khau', '/tai-khoan', '/dieu-khoan', '/chinh-sach-bao-mat'];
const MAX_PAGES = 400;

const queue = seeds.map((path) => new URL(path, base).href);
const seen = new Set(queue);
const broken = [];
let checked = 0;

function linksIn(html, pageUrl) {
  const found = [];
  for (const match of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
    const raw = match[1].replace(/&amp;/g, '&');
    // Bỏ qua chuỗi template JavaScript trong thẻ <script> (ví dụ src="${item.photo}"): không phải liên kết thật.
    if (/^(?:#|mailto:|tel:|javascript:|data:)/i.test(raw) || raw.includes('${')) continue;
    let url;
    try {
      url = new URL(raw, pageUrl);
    } catch {
      continue;
    }
    if (url.origin !== base.origin || url.pathname.startsWith('/api/')) continue;
    url.hash = '';
    found.push(url.href);
  }
  return found;
}

while (queue.length > 0 && checked < MAX_PAGES) {
  const url = queue.shift();
  checked += 1;
  let response;
  try {
    response = await fetch(url, { redirect: 'follow' });
  } catch (error) {
    broken.push(`${url} — không kết nối được (${error.cause?.code ?? error.message})`);
    continue;
  }
  if (response.status >= 400) {
    broken.push(`${new URL(url).pathname}${new URL(url).search} — HTTP ${response.status}`);
    continue;
  }
  if (!(response.headers.get('content-type') ?? '').includes('text/html')) continue;
  for (const link of linksIn(await response.text(), url)) {
    if (seen.has(link)) continue;
    seen.add(link);
    queue.push(link);
  }
}

console.log(`Đã kiểm tra ${checked} đường dẫn nội bộ từ ${base.origin}.`);
if (broken.length > 0) {
  console.log(`Liên kết chết (${broken.length}):\n- ${broken.join('\n- ')}`);
  process.exitCode = 1;
} else {
  console.log('Không có liên kết chết.');
}
