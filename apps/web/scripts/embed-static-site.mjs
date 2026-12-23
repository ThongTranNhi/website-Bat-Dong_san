// Chép website tĩnh `dist/` (gốc repo) vào `apps/web/public/` trước `next build`, để một project Vercel phục vụ cả
// website tĩnh lẫn ứng dụng Next trên cùng domain. Nội dung website giữ nguyên, không biến đổi tệp nào.
//
// Chỉ chạy trên Vercel (VERCEL=1) hoặc khi gọi với --force (CI kiểm tra), để không làm bẩn thư mục `public/` trên máy
// phát triển. Tệp đã có trong `public/` với nội dung khác → dừng build thay vì ghi đè.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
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
  // withFileTypes: loại tệp lấy từ chính lần đọc thư mục, không stat lại đường dẫn rồi mới dùng (tránh check-then-use).
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const { name } = entry;
    if (SKIP.has(name) || name.startsWith('.')) continue;
    const source = join(directory, name);
    const target = join(TARGET, relative(SOURCE, source));
    // Liên kết tượng trưng có thể trỏ ra ngoài dist/: không chép.
    if (entry.isSymbolicLink() || !(entry.isDirectory() || entry.isFile())) continue;
    if (entry.isDirectory()) {
      walk(source);
      continue;
    }
    mkdirSync(dirname(target), { recursive: true });
    // Đọc nguồn đúng một lần; ghi với cờ 'wx': tạo mới hoặc thất bại, không bao giờ ghi đè (không có khoảng hở
    // giữa kiểm tra và ghi).
    const content = readFileSync(source);
    try {
      writeFileSync(target, content, { flag: 'wx' });
      copied += 1;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      if (readFileSync(target).equals(content)) identical += 1;
      else conflicts.push(relative(SOURCE, source));
    }
  }
}

walk(SOURCE);
if (conflicts.length > 0) {
  console.error(`embed-static-site: tệp trùng tên khác nội dung trong public/: ${conflicts.join(', ')}`);
  process.exit(1);
}
console.log(`embed-static-site: chép ${copied} tệp, ${identical} tệp đã có sẵn giống hệt`);
