// Chép website tĩnh `dist/` (gốc repo) vào `apps/web/public/` trước `next build`, để một project Vercel phục vụ cả
// website tĩnh lẫn ứng dụng Next trên cùng domain. Nội dung website giữ nguyên, không biến đổi tệp nào.
//
// Chỉ chạy trên Vercel (VERCEL=1) hoặc khi gọi với --force (CI kiểm tra), để không làm bẩn thư mục `public/` trên máy
// phát triển. Tệp đã có trong `public/` với nội dung khác → dừng build thay vì ghi đè.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB_ROOT = fileURLToPath(new URL('..', import.meta.url));
const SOURCE = join(WEB_ROOT, '..', '..', 'dist');
const TARGET = join(WEB_ROOT, 'public');
const SKIP = new Set(['.DS_Store', 'Thumbs.db']);

if (process.env.VERCEL !== '1' && !process.argv.includes('--force')) {
  console.log('embed-static-site: bỏ qua (chỉ chạy trên Vercel hoặc với --force)');
  process.exit(0);
}
if (!existsSync(join(SOURCE, 'index.html'))) {
  console.error(`embed-static-site: không thấy ${join(SOURCE, 'index.html')}`);
  process.exit(1);
}

let copied = 0;
let identical = 0;
const conflicts = [];

function walk(directory) {
  for (const name of readdirSync(directory)) {
    if (SKIP.has(name) || name.startsWith('.')) continue;
    const source = join(directory, name);
    const target = join(TARGET, relative(SOURCE, source));
    if (statSync(source).isDirectory()) {
      walk(source);
      continue;
    }
    if (existsSync(target)) {
      if (readFileSync(target).equals(readFileSync(source))) identical += 1;
      else conflicts.push(relative(SOURCE, source));
      continue;
    }
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(source, target);
    copied += 1;
  }
}

walk(SOURCE);
if (conflicts.length > 0) {
  console.error(`embed-static-site: tệp trùng tên khác nội dung trong public/: ${conflicts.join(', ')}`);
  process.exit(1);
}
console.log(`embed-static-site: chép ${copied} tệp, ${identical} tệp đã có sẵn giống hệt`);
