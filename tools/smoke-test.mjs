#!/usr/bin/env node
// Smoke test sau deploy: kiểm tra nhanh một URL Website (Vercel) đang hoạt động đúng, gồm cả API trên Render qua proxy.
//
//   node tools/smoke-test.mjs https://<domain>                 # Website (mặc định tự nhận diện)
//   node tools/smoke-test.mjs https://<admin>.vercel.app admin  # project Admin
//
// Không gửi dữ liệu, không đăng nhập, không ghi gì vào database. Deployment Preview của Vercel có Deployment Protection:
// đặt VERCEL_AUTOMATION_BYPASS_SECRET để gửi header x-vercel-protection-bypass.
// API Render Free có thể đang ngủ (~1 phút để thức dậy): health check được thử lại tới API_WAKE_TIMEOUT_MS.

const [rawUrl, kindArgument = 'auto'] = process.argv.slice(2);
if (!rawUrl) {
  console.error('Cách dùng: node tools/smoke-test.mjs <url> [web|admin|auto]');
  process.exit(2);
}
const BASE = rawUrl.replace(/\/+$/, '');
const BYPASS = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
const API_WAKE_TIMEOUT_MS = Number(process.env.API_WAKE_TIMEOUT_MS ?? 180_000);
const REQUIRED_HEADERS = ['x-content-type-options', 'x-frame-options', 'strict-transport-security'];

const failures = [];
const results = [];

async function get(path, init = {}) {
  const headers = { 'user-agent': 'asteria-smoke-test', ...(BYPASS ? { 'x-vercel-protection-bypass': BYPASS } : {}), ...init.headers };
  const response = await fetch(`${BASE}${path}`, { redirect: 'follow', ...init, headers, signal: AbortSignal.timeout(init.timeoutMs ?? 30_000) });
  const body = await response.text();
  return { status: response.status, headers: response.headers, body };
}

async function check(name, fn) {
  try {
    await fn();
    results.push(`  ✓ ${name}`);
  } catch (error) {
    failures.push(name);
    results.push(`  ✗ ${name}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

/**
 * Đường dẫn các trường liên hệ (số điện thoại, email, Zalo…) trong JSON. Phương án B: khách chỉ liên hệ doanh nghiệp,
 * nên trường liên hệ chỉ được phép dưới `advisor` (tư vấn viên của doanh nghiệp), không bao giờ của chủ nhà.
 */
function contactFields(value, path = 'root') {
  if (Array.isArray(value)) return value.flatMap((item) => contactFields(item, `${path}[]`));
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, child]) => {
    const childPath = `${path}.${key}`;
    const own = /phone|email|zalo|contact/i.test(key) ? [childPath] : [];
    return [...own, ...contactFields(child, childPath)];
  });
}

async function waitForApi() {
  const started = Date.now();
  let last = 'chưa có phản hồi';
  while (Date.now() - started < API_WAKE_TIMEOUT_MS) {
    try {
      const response = await get('/api/v1/health/live', { timeoutMs: 60_000 });
      if (response.status === 200) return Date.now() - started;
      last = `HTTP ${response.status}`;
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 10_000));
  }
  throw new Error(`API không phản hồi sau ${API_WAKE_TIMEOUT_MS / 1000}s (${last})`);
}

async function detectKind() {
  if (kindArgument !== 'auto') return kindArgument;
  const login = await get('/dang-nhap');
  return login.status === 200 ? 'web' : 'admin';
}

async function smokeWeb() {
  await check('Trang chủ (website tĩnh) 200 + header bảo mật', async () => {
    const home = await get('/');
    expect(home.status === 200, `HTTP ${home.status}`);
    expect(/<title>[^<]*Asteria/i.test(home.body), 'không thấy tiêu đề Asteria');
    for (const header of REQUIRED_HEADERS) expect(home.headers.has(header), `thiếu header ${header}`);
    const csp = home.headers.get('content-security-policy') ?? home.headers.get('content-security-policy-report-only');
    expect(Boolean(csp && csp.includes('report-uri /api/v1/security/csp-report')), 'thiếu Content-Security-Policy (hoặc bản Report-Only)');
  });
  for (const page of ['/category.html', '/news.html', '/dang-nhap', '/dang-ky']) {
    await check(`${page} 200`, async () => {
      const response = await get(page);
      expect(response.status === 200, `HTTP ${response.status}`);
    });
  }
  await check('Trang không tồn tại trả 404', async () => {
    expect((await get('/trang-khong-ton-tai-smoke')).status === 404, 'không phải 404');
  });
  await check('/api/docs không công khai', async () => {
    expect((await get('/api/docs')).status === 404, 'không phải 404');
  });

  let apiAwake = false;
  await check('API (Render) thức dậy và /health/live 200', async () => {
    const ms = await waitForApi();
    apiAwake = true;
    results.push(`    (API phản hồi sau ${Math.round(ms / 1000)}s)`);
  });
  if (!apiAwake) return;

  await check('/health/ready: database kết nối được', async () => {
    const ready = await get('/api/v1/health/ready');
    expect(ready.status === 200, `HTTP ${ready.status}`);
  });
  await check('Cài đặt công khai (hotline) đọc được: migration platform_operations đã áp dụng', async () => {
    const settings = await get('/api/v1/settings/public');
    expect(settings.status === 200, `HTTP ${settings.status}`);
    expect('company.hotline' in JSON.parse(settings.body), 'thiếu company.hotline');
  });
  await check('Phản hồi API không được cache (no-store), không lộ framework', async () => {
    const me = await get('/api/v1/auth/me');
    expect(me.status === 401, `GET /auth/me khi chưa đăng nhập: HTTP ${me.status}`);
    expect((me.headers.get('cache-control') ?? '').includes('no-store'), `Cache-Control: ${me.headers.get('cache-control')}`);
    expect(!me.headers.has('x-powered-by'), 'lộ X-Powered-By');
  });
  await check('Danh mục công khai trả dữ liệu, không có thông tin liên hệ chủ nhà', async () => {
    const listings = await get('/api/v1/listings?page=1&pageSize=5');
    expect(listings.status === 200, `HTTP ${listings.status}`);
    const json = JSON.parse(listings.body);
    expect(Array.isArray(json.items), 'thiếu items');
    const leaks = contactFields(json).filter((path) => !/\.advisor\./.test(path));
    expect(leaks.length === 0, `phản hồi công khai có trường liên hệ: ${leaks.join(', ')}`);
  });
  await check('Admin phục vụ qua /admin trên cùng domain', async () => {
    const admin = await get('/admin/');
    expect(admin.status === 200, `HTTP ${admin.status}`);
    expect(/<div id="root">/.test(admin.body), 'không phải trang Admin');
  });
}

async function smokeAdmin() {
  await check('Admin /admin/ 200 + chặn nhúng iframe', async () => {
    const admin = await get('/admin/');
    expect(admin.status === 200, `HTTP ${admin.status}`);
    expect(admin.headers.get('x-frame-options') === 'DENY', 'thiếu X-Frame-Options: DENY');
    const asset = admin.body.match(/\/admin\/assets\/[^"]+\.js/)?.[0];
    expect(asset, 'không thấy asset JS');
    const script = await get(asset);
    expect(script.status === 200 && /javascript/.test(script.headers.get('content-type') ?? ''), `asset ${script.status}`);
  });
  await check('SPA: đường dẫn sâu trả index.html', async () => {
    const deep = await get('/admin/lead');
    expect(deep.status === 200 && /<div id="root">/.test(deep.body), `HTTP ${deep.status}`);
  });
}

const kind = await detectKind();
console.log(`Smoke test ${kind}: ${BASE}`);
if (kind === 'admin') await smokeAdmin();
else await smokeWeb();
console.log(results.join('\n'));
if (failures.length > 0) {
  console.error(`\n${failures.length} kiểm tra thất bại.`);
  process.exit(1);
}
console.log('\nTất cả kiểm tra đạt.');
