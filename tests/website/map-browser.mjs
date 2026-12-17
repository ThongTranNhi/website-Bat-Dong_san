// Regression trên trình duyệt thật cho bản đồ (Phase 1.1): mở mọi trang quận và trang danh mục ở 3 cỡ
// màn hình, bấm "Xem bản đồ" trên di động, yêu cầu 0 lỗi JavaScript và có ghim trên bản đồ.
// Cần website chạy: node tools/preview-server.mjs (http://127.0.0.1:4173) và Google Chrome.
// Chạy: node tests/website/map-browser.mjs   (CHROME_PATH, SITE_URL để đổi mặc định)
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const SITE = (process.env.SITE_URL ?? 'http://127.0.0.1:4173').replace(/\/$/, '');
const SIZES = ['1440x900', '820x1180', '390x844'];
const PAGES = ['quan-1.html', 'thao-dien.html', 'thu-thiem.html', 'phu-my-hung.html', 'category.html?group=ban', 'category.html?group=thue', 'category.html?group=du-an'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = mkdtempSync(join(tmpdir(), 'map-browser-'));
const port = 9400 + Math.floor(Math.random() * 100);
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
let failures = 0;
try {
  let targets;
  for (let i = 0; i < 40 && !targets?.length; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); } catch {} await sleep(250); }
  const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const pending = new Map(); let errors = [];
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errors.push((m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).split('\n')[0]);
  });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await send('Runtime.enable'); await send('Page.enable');
  for (const size of SIZES) {
    const [w, h] = size.split('x').map(Number);
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 });
    for (const page of PAGES) {
      errors = [];
      await send('Page.navigate', { url: `${SITE}/${page}` });
      await sleep(6000);
      const opened = await ev(`(() => { const b = document.querySelector('#map-toggle-btn, #btn-open-map'); if (b && getComputedStyle(b).display !== 'none') { b.click(); return true; } return false; })()`);
      if (opened) await sleep(3000);
      const map = await ev(`(() => { const m = document.querySelector('#district-map, #google-map-container'); if (!m) return null; const r = m.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), pins: m.querySelectorAll('.map-price-pin, .bds-map-pin, .asteria-cluster').length }; })()`);
      const ok = errors.length === 0 && map && map.w > 0 && map.h > 0 && map.pins > 0;
      if (!ok) failures++;
      console.log(`${ok ? '✅' : '❌'} ${size.padEnd(9)} ${page.padEnd(26)} bản đồ ${map ? `${map.w}x${map.h}, ${map.pins} ghim` : 'không có'} | lỗi JS: ${errors.length}${errors.length ? ' — ' + [...new Set(errors)].join(' | ') : ''}`);
    }
  }
  ws.close();
} finally {
  chrome.kill();
  await sleep(500);
  rmSync(profile, { recursive: true, force: true });
}
console.log(failures ? `\n${failures} trường hợp lỗi` : '\nTất cả trang bản đồ đạt');
process.exitCode = failures ? 1 : 0;
