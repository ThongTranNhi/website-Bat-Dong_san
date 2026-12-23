// Sinh tài liệu kiến trúc vào docs/architecture/: sơ đồ CSDL (đọc từ schema.prisma), cây thư mục
// (đối chiếu với ổ đĩa), sơ đồ workflow và trang index.html gộp cả ba.
//
//   node tools/architecture-docs.mjs
//
// Chạy lại sau khi đổi schema hoặc cấu trúc thư mục. Không đọc file .env hay dữ liệu bí mật.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'docs', 'architecture');
const FONT = "font-family=\"'Segoe UI', Roboto, Helvetica, Arial, sans-serif\"";
const MONO = "font-family=\"'Cascadia Code', Consolas, 'Courier New', monospace\"";
const NAVY = '#0f172a';
const GOLD = '#c5a880';

const esc = (value) =>
  String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function svgDoc(width, height, body, title) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
<defs>
  <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#64748b"/></marker>
  <marker id="arrow-gold" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${GOLD}"/></marker>
</defs>
<rect width="100%" height="100%" fill="#ffffff"/>
${body}
</svg>
`;
}

// ---------------------------------------------------------------------------------------------
// 1. Sơ đồ CSDL từ prisma/schema.prisma
// ---------------------------------------------------------------------------------------------

function parseSchema(source) {
  const models = new Map();
  const enums = new Set();
  const blocks = source.matchAll(/^(model|enum)\s+(\w+)\s*\{([\s\S]*?)^\}/gm);
  for (const [, kind, name, body] of blocks) {
    if (kind === 'enum') {
      enums.add(name);
      continue;
    }
    const table = body.match(/@@map\("([^"]+)"\)/)?.[1] ?? name;
    const fields = [];
    for (const raw of body.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('//') || line.startsWith('@@')) continue;
      const m = line.match(/^(\w+)\s+(\w+)(\[\])?(\?)?\s*(.*)$/);
      if (!m) continue;
      const [, field, type, list, optional, attrs] = m;
      fields.push({
        field,
        type,
        list: Boolean(list),
        optional: Boolean(optional),
        column: attrs.match(/@map\("([^"]+)"\)/)?.[1] ?? field,
        id: /@id\b/.test(attrs),
        unique: /@unique\b/.test(attrs),
        relationFields: attrs.match(/@relation\([^)]*fields:\s*\[([^\]]+)\]/)?.[1]
          ?.split(',')
          .map((s) => s.trim()),
      });
    }
    models.set(name, { name, table, fields });
  }
  for (const model of models.values()) {
    const fkFields = new Set(
      model.fields.flatMap((f) => (models.has(f.type) && f.relationFields ? f.relationFields : [])),
    );
    model.columns = model.fields
      .filter((f) => !models.has(f.type))
      .map((f) => ({ ...f, fk: fkFields.has(f.field), isEnum: enums.has(f.type) }));
    model.relations = model.fields
      .filter((f) => models.has(f.type) && f.relationFields)
      .map((f) => ({ target: f.type, fields: f.relationFields }));
  }
  return models;
}

const ERD_COLUMNS = [
  { title: 'Định danh & phân quyền', color: '#2563eb', models: ['User', 'Profile', 'Session'] },
  {
    title: 'Token & phân quyền',
    color: '#2563eb',
    models: ['OtpChallenge', 'EmailDelivery', 'EmailVerificationToken', 'PasswordResetToken', 'Role', 'UserRole', 'Permission', 'RolePermission'],
  },
  { title: 'Bất động sản', color: NAVY, models: ['Location', 'Category', 'Property', 'ModerationDecision'] },
  { title: 'Tin đăng & kiểm duyệt', color: NAVY, models: ['Listing', 'ListingRevision', 'ListingMedia', 'ListingRevisionMedia'] },
  { title: 'Hiển thị website', color: '#a16207', models: ['Advisor', 'Project'] },
  {
    title: 'Hiển thị website · CRM',
    color: '#a16207',
    models: ['ListingShowcase', 'ListingDistrictPlacement', 'Contact', 'Lead'],
  },
  { title: 'CRM · chăm sóc & giao dịch', color: '#047857', models: ['LeadActivity', 'Appointment', 'Deal'] },
  { title: 'Vận hành nền tảng', color: '#7c3aed', models: ['Article', 'AbuseReport', 'Notification', 'AppSetting', 'AuditLog'] },
];
const CRM_MODELS = new Set(['Contact', 'Lead', 'LeadActivity', 'Appointment', 'Deal']);

function renderErd(models) {
  const BOX_W = 350;
  const GAP_X = 110;
  const ROW_H = 17;
  const HEAD_H = 40;
  const GAP_Y = 34;
  const TOP = 120;
  const LEFT = 40;
  const placed = new Map();
  const listed = new Set(ERD_COLUMNS.flatMap((c) => c.models));
  const missing = [...models.keys()].filter((m) => !listed.has(m));
  if (missing.length) throw new Error(`Sơ đồ CSDL chưa xếp chỗ cho model: ${missing.join(', ')}`);

  let maxBottom = 0;
  ERD_COLUMNS.forEach((col, ci) => {
    let y = TOP;
    const x = LEFT + ci * (BOX_W + GAP_X);
    for (const name of col.models) {
      const model = models.get(name);
      if (!model) throw new Error(`Không có model ${name} trong schema.prisma`);
      const height = HEAD_H + model.columns.length * ROW_H + 10;
      const color = CRM_MODELS.has(name) ? '#047857' : col.color;
      placed.set(name, { x, y, w: BOX_W, h: height, model, color });
      y += height + GAP_Y;
    }
    maxBottom = Math.max(maxBottom, y);
  });

  const width = LEFT * 2 + ERD_COLUMNS.length * BOX_W + (ERD_COLUMNS.length - 1) * GAP_X;
  const height = maxBottom + 70;
  const parts = [];
  parts.push(
    `<text x="${LEFT}" y="48" ${FONT} font-size="26" font-weight="700" fill="${NAVY}">Sơ đồ cơ sở dữ liệu · Asteria Property</text>`,
    `<text x="${LEFT}" y="76" ${FONT} font-size="14" fill="#475569">PostgreSQL (Supabase) · sinh từ apps/api/prisma/schema.prisma · ${models.size} bảng · PK = khóa chính, FK = khóa ngoại, UQ = duy nhất, ? = có thể rỗng, [] = mảng</text>`,
  );
  ERD_COLUMNS.forEach((col, ci) => {
    const x = LEFT + ci * (BOX_W + GAP_X);
    parts.push(
      `<text x="${x}" y="${TOP - 14}" ${FONT} font-size="13" font-weight="700" fill="${col.color}" letter-spacing="0.06em">${esc(col.title.toUpperCase())}</text>`,
    );
  });

  // Đường quan hệ: từ cột khóa ngoại tới tiêu đề bảng đích (vẽ trước để nằm dưới các bảng).
  const edges = [];
  for (const [name, box] of placed) {
    for (const rel of box.model.relations) {
      const target = placed.get(rel.target);
      const rowIndex = box.model.columns.findIndex((c) => c.field === rel.fields[0]);
      const y1 = box.y + HEAD_H + rowIndex * ROW_H + ROW_H / 2 + 2;
      const y2 = target.y + HEAD_H / 2;
      let d;
      if (target === box) {
        const xr = box.x + box.w;
        d = `M${xr} ${y1} C${xr + 60} ${y1}, ${xr + 60} ${y2}, ${xr} ${y2}`;
      } else if (Math.abs(target.x - box.x) < 1) {
        const xl = box.x;
        const bend = 46;
        d = `M${xl} ${y1} C${xl - bend} ${y1}, ${xl - bend} ${y2}, ${xl} ${y2}`;
      } else if (target.x > box.x) {
        const x1 = box.x + box.w;
        const x2 = target.x;
        const mid = (x1 + x2) / 2;
        d = `M${x1} ${y1} C${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`;
      } else {
        const x1 = box.x;
        const x2 = target.x + target.w;
        const mid = (x1 + x2) / 2;
        d = `M${x1} ${y1} C${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`;
      }
      edges.push(
        `<path d="${d}" fill="none" stroke="${box.color}" stroke-opacity="0.45" stroke-width="1.4" marker-end="url(#arrow)"><title>${esc(`${box.model.table}.${box.model.columns[rowIndex]?.column} → ${target.model.table}`)}</title></path>`,
      );
    }
  }
  parts.push(`<g>${edges.join('\n')}</g>`);

  for (const [, box] of placed) {
    const { x, y, w, h, model, color } = box;
    parts.push(
      `<g>`,
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#ffffff" stroke="${color}" stroke-width="1.4"/>`,
      `<path d="M${x} ${y + 8}a8 8 0 0 1 8 -8h${w - 16}a8 8 0 0 1 8 8v${HEAD_H - 8}h-${w}z" fill="${color}"/>`,
      `<text x="${x + 12}" y="${y + 18}" ${FONT} font-size="14" font-weight="700" fill="#ffffff">${esc(model.table)}</text>`,
      `<text x="${x + 12}" y="${y + 33}" ${FONT} font-size="11" fill="#ffffff" fill-opacity="0.8">model ${esc(model.name)}</text>`,
    );
    model.columns.forEach((c, i) => {
      const ry = y + HEAD_H + i * ROW_H;
      if (i % 2 === 1) parts.push(`<rect x="${x + 1}" y="${ry}" width="${w - 2}" height="${ROW_H}" fill="#f8fafc"/>`);
      const tags = [c.id ? 'PK' : '', c.fk ? 'FK' : '', c.unique ? 'UQ' : ''].filter(Boolean).join(' ');
      const type = `${c.type}${c.list ? '[]' : ''}${c.optional ? '?' : ''}`;
      parts.push(
        `<text x="${x + 10}" y="${ry + 12.5}" ${MONO} font-size="11" fill="${c.id ? '#b45309' : c.fk ? '#1d4ed8' : '#0f172a'}" font-weight="${c.id || c.fk ? 700 : 400}">${esc(c.column)}</text>`,
        `<text x="${x + w - 52}" y="${ry + 12.5}" ${MONO} font-size="10.5" fill="${c.isEnum ? '#7c3aed' : '#64748b'}" text-anchor="end">${esc(type)}</text>`,
        tags
          ? `<text x="${x + w - 10}" y="${ry + 12.5}" ${FONT} font-size="9.5" font-weight="700" fill="${c.id ? '#b45309' : '#1d4ed8'}" text-anchor="end">${tags}</text>`
          : '',
      );
    });
    parts.push(`</g>`);
  }
  return svgDoc(width, height, parts.join('\n'), 'Sơ đồ cơ sở dữ liệu Asteria Property');
}

// ---------------------------------------------------------------------------------------------
// 2. Cây thư mục (mọi đường dẫn được kiểm tra trên ổ đĩa)
// ---------------------------------------------------------------------------------------------

const subdirs = (path) =>
  readdirSync(join(ROOT, path))
    .filter((n) => !n.startsWith('.') && n !== 'node_modules' && statSync(join(ROOT, path, n)).isDirectory())
    .sort();
const filesIn = (path, pattern) =>
  readdirSync(join(ROOT, path))
    .filter((n) => pattern.test(n) && statSync(join(ROOT, path, n)).isFile())
    .sort();

function folderTree() {
  const modules = subdirs('apps/api/src/modules').map((ctx) => ({
    path: `apps/api/src/modules/${ctx}`,
    name: `${ctx}/`,
    note: subdirs(`apps/api/src/modules/${ctx}`).join(', '),
  }));
  const migrations = subdirs('apps/api/prisma/migrations');
  return [
    { path: '.', name: 'bat-dong-san/', note: 'Monorepo pnpm + turbo', children: [
      { path: 'apps', name: 'apps/', note: 'Ứng dụng', children: [
        { path: 'apps/api', name: 'api/', note: 'Backend NestJS + Prisma (modular monolith)', children: [
          { path: 'apps/api/prisma', name: 'prisma/', note: 'schema.prisma + migration SQL', children: [
            { path: 'apps/api/prisma/schema.prisma', name: 'schema.prisma', note: 'Định nghĩa toàn bộ bảng' },
            { path: 'apps/api/prisma/migrations', name: 'migrations/', note: `${migrations.length} migration: ${migrations.map((m) => m.replace(/^\d+_/, '')).join(', ')}` },
          ] },
          { path: 'apps/api/src', name: 'src/', note: 'Mã nguồn API', children: [
            { path: 'apps/api/src/config', name: 'config/', note: 'Đọc và kiểm tra biến môi trường' },
            { path: 'apps/api/src/database', name: 'database/', note: 'PrismaService (kết nối PostgreSQL)' },
            { path: 'apps/api/src/modules', name: 'modules/', note: 'Bounded context (một thư mục con = một nghiệp vụ)', children: modules },
            { path: 'apps/api/src/scripts', name: 'scripts/', note: filesIn('apps/api/src/scripts', /\.ts$/).join(', ') },
            { path: 'apps/api/src/main.ts', name: 'main.ts', note: 'Khởi động API (cổng 4000, tiền tố /api/v1)' },
          ] },
          { path: 'apps/api/test', name: 'test/', note: 'Test e2e + hợp đồng website ↔ API (Vitest)' },
          { path: 'apps/api/.env.example', name: '.env.example', note: 'Mẫu biến môi trường (không chứa giá trị thật)' },
        ] },
        { path: 'apps/web', name: 'web/', note: 'Next.js cho khách + Member (đang khởi tạo)' },
        { path: 'apps/admin', name: 'admin/', note: 'React + Vite cho nhân viên (đang khởi tạo)' },
      ] },
      { path: 'dist', name: 'dist/', note: 'Website tĩnh đang chạy (HTML/CSS/JS)', children: [
        { path: 'dist', name: '*.html', note: filesIn('dist', /\.html$/).join(', ') },
        { path: 'dist', name: '*-api.js', note: `${filesIn('dist', /-api\.js$/).join(', ')} (gọi backend; chỉ khi API lỗi/chậm mới giữ dữ liệu tĩnh)` },
        { path: 'dist', name: '*-data.js', note: `${filesIn('dist', /-data\.js$/).join(', ')} (dữ liệu tĩnh dự phòng)` },
        { path: 'dist/assets', name: 'assets/', note: 'Ảnh, mặt bằng, avatar chuyên viên' },
      ] },
      { path: 'docs', name: 'docs/', note: 'Tài liệu', children: [
        { path: 'docs/architecture', name: 'architecture/', note: 'Sơ đồ kiến trúc (SVG) + index.html gộp tất cả' },
      ] },
      { path: 'infrastructure', name: 'infrastructure/', note: 'Triển khai', children: [
        { path: 'infrastructure/docker', name: 'docker/', note: `docker-compose.yml, ${filesIn('infrastructure/docker', /Dockerfile$/).join(', ')}` },
        { path: 'infrastructure/nginx', name: 'nginx/', note: 'nginx.conf (reverse proxy)' },
      ] },
      { path: 'packages', name: 'packages/', note: 'Thư viện dùng chung', children: subdirs('packages').map((p) => ({
        path: `packages/${p}`,
        name: `${p}/`,
        note: {
          'api-client': 'Typed API client',
          config: 'tsconfig.base.json, cấu hình Tailwind dùng chung',
          contracts: 'DTO, enum, hợp đồng API dùng chung',
          ui: 'Design system dùng chung',
          utils: 'Hàm tiện ích dùng chung',
        }[p] ?? '',
      })) },
      { path: 'tools', name: 'tools/', note: 'Công cụ phát triển', children: [
        { path: 'tools/preview-server.mjs', name: 'preview-server.mjs', note: 'Chạy website tĩnh: node tools/preview-server.mjs → http://127.0.0.1:4173' },
        { path: 'tools/architecture-docs.mjs', name: 'architecture-docs.mjs', note: 'Sinh lại tài liệu trong docs/architecture' },
      ] },
      { path: 'package.json', name: 'package.json', note: 'Script chung của monorepo (bắt buộc ở gốc)' },
      { path: 'pnpm-workspace.yaml', name: 'pnpm-workspace.yaml', note: 'Khai báo workspace pnpm (bắt buộc ở gốc)' },
      { path: 'pnpm-lock.yaml', name: 'pnpm-lock.yaml', note: 'Khóa phiên bản thư viện (bắt buộc ở gốc)' },
      { path: 'turbo.json', name: 'turbo.json', note: 'Pipeline build/test của turbo (bắt buộc ở gốc)' },
      { path: '.gitignore', name: '.gitignore', note: 'Bỏ qua .env, node_modules, *.md… (bắt buộc ở gốc)' },
    ] },
  ];
}

function flattenTree(nodes, depth = 0, out = []) {
  for (const node of nodes) {
    if (!existsSync(join(ROOT, node.path))) throw new Error(`Cây thư mục: không có ${node.path}`);
    out.push({ depth, name: node.name, note: node.note ?? '', isDir: node.name.endsWith('/') });
    if (node.children) flattenTree(node.children, depth + 1, out);
  }
  return out;
}

function renderTree() {
  const rows = flattenTree(folderTree());
  const ROW_H = 26;
  const TOP = 110;
  const NAME_X = 40;
  const NOTE_X = 520;
  const width = 1500;
  const height = TOP + rows.length * ROW_H + 50;
  const parts = [
    `<text x="40" y="48" ${FONT} font-size="26" font-weight="700" fill="${NAVY}">Cấu trúc thư mục · Asteria Property</text>`,
    `<text x="40" y="76" ${FONT} font-size="14" fill="#475569">Tệp Markdown (*.md) chỉ giữ trên máy, không đưa lên GitHub · node_modules, apps/api/dist, .env không có trong repo</text>`,
  ];
  rows.forEach((row, i) => {
    const y = TOP + i * ROW_H;
    if (i % 2 === 0) parts.push(`<rect x="24" y="${y - 17}" width="${width - 48}" height="${ROW_H}" fill="#f8fafc"/>`);
    const indent = NAME_X + row.depth * 24;
    if (row.depth > 0) {
      parts.push(`<path d="M${indent - 16} ${y - 18}V${y - 5}h11" fill="none" stroke="#cbd5e1" stroke-width="1.2"/>`);
    }
    parts.push(
      `<text x="${indent}" y="${y}" ${MONO} font-size="13.5" font-weight="${row.isDir ? 700 : 400}" fill="${row.isDir ? NAVY : '#334155'}">${esc(row.name)}</text>`,
      `<text x="${NOTE_X}" y="${y}" ${FONT} font-size="13" fill="#475569">${esc(row.note)}</text>`,
    );
  });
  return svgDoc(width, height, parts.join('\n'), 'Cấu trúc thư mục Asteria Property');
}

// ---------------------------------------------------------------------------------------------
// 3. Thành phần vẽ dùng chung + trạng thái triển khai
// ---------------------------------------------------------------------------------------------

/**
 * Mọi khối trong sơ đồ mang một trong ba trạng thái. Trạng thái được suy ra từ code khi có thể
 * (thư mục module rỗng → dự kiến; endpoint được website gọi → đã triển khai), phần còn lại ghi
 * tay ngay cạnh nội dung và được kiểm tra với code (endpoint, thư mục) khi sinh.
 */
const STATUS = {
  done: {
    label: 'Đã triển khai',
    stroke: '#15803d',
    fill: '#f0fdf4',
    dash: '',
    text: NAVY,
    meaning: 'Có code + test và đang được dùng (API kèm giao diện gọi tới, hoặc hạ tầng đang chạy).',
  },
  wip: {
    label: 'Đang phát triển',
    stroke: '#b45309',
    fill: '#fffbeb',
    dash: ' stroke-dasharray="7 4"',
    text: NAVY,
    meaning: 'Có một phần: API có code + test nhưng chưa có giao diện gọi, hoặc cấu hình có sẵn nhưng chưa chạy thử.',
  },
  plan: {
    label: 'Dự kiến',
    stroke: '#94a3b8',
    fill: '#f8fafc',
    dash: ' stroke-dasharray="2 4"',
    text: '#64748b',
    meaning: 'Chưa có code: mới là thư mục trống hoặc kế hoạch.',
  },
};

const pillWidth = (status) => Math.round(STATUS[status].label.length * 6.3 + 18);
function pill(x, y, status) {
  const s = STATUS[status];
  const w = pillWidth(status);
  return (
    `<rect x="${x}" y="${y}" width="${w}" height="18" rx="9" fill="${s.stroke}"/>` +
    `<text x="${x + w / 2}" y="${y + 12.8}" ${FONT} font-size="10.5" font-weight="700" fill="#ffffff" text-anchor="middle">${esc(s.label)}</text>`
  );
}

function legend(x, y) {
  return Object.keys(STATUS)
    .map((key, i) => {
      const yy = y + i * 24;
      return (
        pill(x, yy, key) +
        `<text x="${x + 118}" y="${yy + 13}" ${FONT} font-size="12.5" fill="#475569">${esc(STATUS[key].meaning)}</text>`
      );
    })
    .join('\n');
}

function header(title, subtitle) {
  return (
    `<text x="40" y="48" ${FONT} font-size="26" font-weight="700" fill="${NAVY}">${esc(title)}</text>` +
    `<text x="40" y="76" ${FONT} font-size="14" fill="#475569">${esc(subtitle)}</text>`
  );
}

/** Khối có viền theo trạng thái. Dòng là chuỗi, hoặc { text, mono, color, bold }. */
function sbox(x, y, w, h, title, lines, status, { center = false, showPill = true, pillBelow = false } = {}) {
  const s = STATUS[status];
  const tx = center ? x + w / 2 : x + 14;
  const anchor = center ? 'middle' : 'start';
  const out = [
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${s.fill}" stroke="${s.stroke}" stroke-width="1.6"${s.dash}/>`,
    `<text x="${tx}" y="${y + 24}" ${FONT} font-size="14.5" font-weight="700" fill="${s.text}" text-anchor="${anchor}">${esc(title)}</text>`,
  ];
  const below = showPill && (center || pillBelow);
  if (showPill) {
    const px = center ? x + w / 2 - pillWidth(status) / 2 : pillBelow ? x + 14 : x + w - pillWidth(status) - 10;
    out.push(pill(px, below ? y + 32 : y + 10, status));
  }
  const top = below ? y + 68 : y + 46;
  lines.forEach((line, i) => {
    const item = typeof line === 'string' ? { text: line } : line;
    out.push(
      `<text x="${tx}" y="${top + i * 17}" ${item.mono ? MONO : FONT} font-size="${item.mono ? 11.5 : 12.5}" font-weight="${item.bold ? 700 : 400}" fill="${item.color ?? (status === 'plan' ? '#64748b' : '#475569')}" text-anchor="${anchor}">${esc(item.text)}</text>`,
    );
  });
  return out.join('\n');
}

function box(x, y, w, h, title, lines, { fill = '#ffffff', stroke = NAVY, titleColor = NAVY } = {}) {
  const out = [
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>`,
    `<text x="${x + w / 2}" y="${y + 24}" ${FONT} font-size="14.5" font-weight="700" fill="${titleColor}" text-anchor="middle">${esc(title)}</text>`,
  ];
  lines.forEach((line, i) => {
    out.push(`<text x="${x + w / 2}" y="${y + 45 + i * 17}" ${FONT} font-size="12" fill="#475569" text-anchor="middle">${esc(line)}</text>`);
  });
  return out.join('\n');
}

const HALO = 'paint-order="stroke" stroke="#ffffff" stroke-width="4" stroke-linejoin="round"';
const arrow = (x1, y1, x2, y2, { gold = false, dash = false, label = '' } = {}) =>
  `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${gold ? GOLD : '#64748b'}" stroke-width="1.8" fill="none"${dash ? ' stroke-dasharray="6 5"' : ''} marker-end="url(#${gold ? 'arrow-gold' : 'arrow'})"/>` +
  (label
    ? `<text x="${(x1 + x2) / 2}" y="${Math.min(y1, y2) - 8}" ${FONT} font-size="11.5" fill="#64748b" text-anchor="middle" ${HALO}>${esc(label)}</text>`
    : '');

/** Mũi tên theo trạng thái: liền (đã có), gạch (đang phát triển), chấm (dự kiến). */
function sarrow(points, status, label = '', labelAt = null) {
  const s = STATUS[status];
  const color = status === 'done' ? '#64748b' : s.stroke;
  const d = points.map(([px, py], i) => `${i ? 'L' : 'M'}${px} ${py}`).join('');
  const [lx, ly] = labelAt ?? [(points[0][0] + points.at(-1)[0]) / 2 + 8, (points[0][1] + points.at(-1)[1]) / 2 + 4];
  return (
    `<path d="${d}" stroke="${color}" stroke-width="1.8" fill="none"${s.dash} marker-end="url(#arrow)"/>` +
    (label ? `<text x="${lx}" y="${ly}" ${FONT} font-size="11.5" fill="#475569" ${HALO}>${esc(label)}</text>` : '')
  );
}

function section(y, title, subtitle, status = null, right = 1560) {
  const titleWidth = title.length * 10.2;
  return (
    `<text x="40" y="${y}" ${FONT} font-size="19" font-weight="700" fill="${NAVY}">${esc(title)}</text>` +
    (status ? pill(52 + titleWidth, y - 14, status) : '') +
    `<text x="40" y="${y + 22}" ${FONT} font-size="13" fill="#64748b">${esc(subtitle)}</text>` +
    `<path d="M40 ${y + 34}H${right}" stroke="#e2e8f0"/>`
  );
}

// ---------------------------------------------------------------------------------------------
// 4. Đọc code thật: controller (endpoint) và module (thư mục rỗng hay có code)
// ---------------------------------------------------------------------------------------------

function walk(dir) {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const rel = `${dir}/${name}`;
    return statSync(join(ROOT, rel)).isDirectory() ? walk(rel) : [rel];
  });
}

const API_PREFIX = '/api/v1';
const HTTP_DECORATOR = /^@(Get|Post|Patch|Put|Delete)\((?:'([^']*)')?\)/;

function parseControllers() {
  const files = walk('apps/api/src/modules').filter((f) => f.endsWith('.controller.ts'));
  const sources = files.map((file) => ({ file, src: readFileSync(join(ROOT, file), 'utf8') }));
  const constants = new Map();
  for (const { src } of sources) {
    for (const m of src.matchAll(/export const (\w+) = '([^']+)'/g)) constants.set(m[1], m[2]);
  }
  const resolve = (token) => (/^'.*'$/.test(token) ? token.slice(1, -1) : (constants.get(token) ?? token));
  const endpoints = [];
  let decoratorCount = 0;
  for (const { file, src } of sources) {
    const [, , , , context, module] = file.split('/');
    let pending = [];
    let classDecorators = null;
    let prefix = '';
    for (const raw of src.split(/\r?\n/)) {
      const line = raw.trim();
      if (line.startsWith('@')) {
        if (HTTP_DECORATOR.test(line)) decoratorCount += 1;
        pending.push(line);
        continue;
      }
      if (/^export class /.test(line)) {
        classDecorators = pending;
        prefix = pending.map((d) => d.match(/^@Controller\('([^']*)'\)/)?.[1]).find((v) => v !== undefined) ?? '';
        pending = [];
        continue;
      }
      if (!classDecorators) continue;
      const sig = line.match(/^(?:async\s+)?(\w+)\s*\(/);
      if (!sig || ['if', 'for', 'while', 'switch', 'return', 'await', 'throw', 'catch', 'super'].includes(sig[1])) continue;
      const http = pending.map((d) => d.match(HTTP_DECORATOR)).find(Boolean);
      if (http) {
        const decorators = [...classDecorators, ...pending];
        const roles = decorators
          .map((d) => d.match(/^@Roles\(([^)]*)\)/)?.[1])
          .filter(Boolean)
          .flatMap((list) => list.split(',').map((t) => resolve(t.trim())));
        const permissions = decorators
          .map((d) => d.match(/^@RequirePermissions\(([^)]*)\)/)?.[1])
          .filter(Boolean)
          .flatMap((list) => list.split(',').map((t) => resolve(t.trim())));
        const isPublic = decorators.some((d) => d.startsWith('@Public('));
        endpoints.push({
          method: http[1].toUpperCase(),
          path: `${API_PREFIX}/${[prefix, http[2]].filter(Boolean).join('/')}`,
          context,
          module,
          file,
          handler: sig[1],
          summary: pending.map((d) => d.match(/summary: '([^']*)'/)?.[1]).find(Boolean) ?? '',
          access: isPublic
            ? 'Công khai'
            : permissions.length
              ? `Quyền ${permissions.join(', ')}`
              : roles.length
                ? `Role ${roles.join(', ')}`
                : 'Cần đăng nhập',
          rateLimited: decorators.some((d) => /RateLimit\(\)/.test(d)),
        });
      }
      pending = [];
    }
  }
  if (endpoints.length !== decoratorCount) {
    throw new Error(`Đọc controller: thấy ${decoratorCount} decorator HTTP nhưng chỉ ghép được ${endpoints.length} endpoint`);
  }
  return endpoints;
}

/** Endpoint mà website trong dist/ đang gọi. Mỗi dòng được kiểm tra với cả controller và mã website. */
const WEBSITE_USES = [
  { key: 'POST /leads', file: 'app.js', needle: '/leads', page: 'Form tư vấn / xem nhà / bảng giá (app.js)' },
  { key: 'GET /listings', file: 'catalog-api.js', needle: "'/listings?'", page: 'category.html: danh sách tin (catalog-api.js)' },
  { key: 'GET /districts/:district/listings', file: 'district-api.js', needle: "'/districts/'", page: '4 trang quận (district-api.js)' },
  { key: 'GET /projects', file: 'projects-api.js', needle: "'/projects'", page: 'Trang chủ: dự án (projects-api.js)' },
  { key: 'GET /collections/:collection', file: 'projects-api.js', needle: "'/collections/'", page: 'Trang chủ: Độc quyền Asteria (projects-api.js)' },
];

const endpointKey = (e) => `${e.method} ${e.path.slice(API_PREFIX.length)}`;

function analyse() {
  const endpoints = parseControllers();
  const keys = new Set(endpoints.map(endpointKey));
  for (const use of WEBSITE_USES) {
    if (!keys.has(use.key)) throw new Error(`WEBSITE_USES: không có endpoint ${use.key}`);
    if (!readFileSync(join(ROOT, 'dist', use.file), 'utf8').includes(use.needle)) {
      throw new Error(`WEBSITE_USES: dist/${use.file} không gọi ${use.key}`);
    }
  }
  const used = new Map(WEBSITE_USES.map((u) => [u.key, u.page]));
  for (const e of endpoints) {
    e.usedBy = used.get(endpointKey(e)) ?? null;
    e.status = e.usedBy ? 'done' : 'wip';
  }
  const modules = subdirs('apps/api/src/modules').map((context) => ({
    context,
    subs: subdirs(`apps/api/src/modules/${context}`).map((name) => ({
      name,
      implemented: walk(`apps/api/src/modules/${context}/${name}`).some((f) => f.endsWith('.ts') && !f.endsWith('.spec.ts')),
    })),
  }));
  const moduleImplemented = (path) => {
    const [context, name] = path.split('/');
    const sub = modules.find((m) => m.context === context)?.subs.find((s) => s.name === name);
    if (!sub) throw new Error(`Không có module ${path}`);
    return sub.implemented;
  };
  return { endpoints, keys, modules, moduleImplemented };
}

// ---------------------------------------------------------------------------------------------
// 5. Workflow
// ---------------------------------------------------------------------------------------------

function renderWorkflow({ endpoints }) {
  const p = [
    header(
      'Workflow · Asteria Property',
      'Doanh nghiệp trung gian: Member tạo nguồn cung (đăng tin), doanh nghiệp quản lý nguồn cầu (khách) và phân công Sales. Backend NestJS kiểm soát quyền, bảo mật và trạng thái.',
    ),
    legend(40, 98),
  ];

  // A. Luồng dữ liệu
  let y = 200;
  p.push(section(y, 'A. Luồng dữ liệu của website', 'Trang hiện dữ liệu tĩnh ngay, rồi thay bằng dữ liệu API nếu API trả lời trong 10 giây (kể cả 0 tin: tin đã ẩn / hết hạn / đã bán không hiện lại). Chỉ khi API lỗi hoặc chậm mới giữ dữ liệu tĩnh.', 'done'));
  y += 60;
  p.push(
    box(40, y, 220, 110, 'Trình duyệt', ['Khách truy cập', 'website Asteria']),
    box(320, y, 300, 110, 'Website tĩnh (dist/)', ['HTML/CSS/JS + *-data.js', 'hiện dữ liệu tĩnh ngay', '*-api.js gọi API (timeout 10s)']),
    box(680, y, 330, 110, 'API NestJS  /api/v1', ['Guard, Zod, rate limit, CORS', 'Không trả PII của chủ nhà', 'Swagger tắt ở production'], { stroke: GOLD }),
    box(1070, y, 220, 110, 'Prisma ORM', ['Truy vấn có kiểu', 'migrate deploy']),
    box(1350, y, 210, 110, 'Supabase', ['PostgreSQL', 'RLS bật, thu hồi quyền anon/', 'authenticated/service_role']),
    arrow(260, y + 55, 320, y + 55),
    arrow(620, y + 45, 680, y + 45, { gold: true, label: 'fetch' }),
    arrow(680, y + 75, 620, y + 75, { dash: true, label: 'JSON' }),
    arrow(1010, y + 55, 1070, y + 55),
    arrow(1290, y + 55, 1350, y + 55),
  );
  y += 136;
  const used = endpoints.filter((e) => e.usedBy);
  p.push(
    `<text x="320" y="${y}" ${FONT} font-size="13" font-weight="700" fill="${NAVY}">Endpoint website đang gọi (đọc từ controller + mã trong dist/)</text>`,
    `<text x="1560" y="${y}" ${FONT} font-size="12" fill="#64748b" text-anchor="end">Đủ ${endpoints.length} endpoint: xem sơ đồ API</text>`,
  );
  used.forEach((e, i) => {
    p.push(
      `<text x="320" y="${y + 24 + i * 20}" ${MONO} font-size="12" fill="#1d4ed8">${esc(`${e.method} ${e.path}`)}</text>`,
      `<text x="760" y="${y + 24 + i * 20}" ${FONT} font-size="12" fill="#475569">${esc(e.usedBy)}</text>`,
    );
  });

  // B. Vòng đời tin đăng
  y += 24 + used.length * 20 + 40;
  p.push(section(y, 'B. Vòng đời tin đăng', 'Backend và test đã xong; chưa có giao diện Member/Admin, nên hiện chỉ gọi được qua API. Thông tin chủ nhà chỉ Member và nhân viên thấy.', 'wip'));
  y += 60;
  const states = [
    ['Member tạo tin', 'DRAFT', ['Soạn nội dung,', 'giá, địa chỉ']],
    ['Gửi duyệt', 'PENDING_REVIEW', ['revision SUBMITTED']],
    ['Kiểm duyệt', 'Nhân viên', ['checklist + quyết định']],
    ['Công khai', 'PUBLISHED', ['revision APPROVED', 'tạo slug']],
    ['Lưu trữ', 'ARCHIVED', ['ẩn khỏi website']],
  ];
  states.forEach(([title, status, lines], i) => {
    const x = 40 + i * 310;
    p.push(box(x, y, 250, 100, title, [status, ...lines], { stroke: i === 3 ? GOLD : NAVY }));
    if (i < states.length - 1) p.push(arrow(x + 250, y + 50, x + 310, y + 50));
  });
  p.push(
    `<path d="M745 ${y + 100}V${y + 150}H165V${y + 104}" fill="none" stroke="#b91c1c" stroke-width="1.6" stroke-dasharray="6 5" marker-end="url(#arrow)"/>`,
    `<text x="455" y="${y + 143}" ${FONT} font-size="12" fill="#b91c1c" text-anchor="middle">CHANGES_REQUESTED / REJECTED → Member sửa và gửi lại</text>`,
  );

  // C. CRM
  y += 190;
  p.push(section(y, 'C. Khách hàng và CRM', 'Đã có: POST /leads tạo lead NEW, GET /crm/leads để xem. Chuyển trạng thái và phân công Sales: dự kiến (các trạng thái mới có trong schema).'));
  y += 60;
  const leads = ['NEW', 'ASSIGNED', 'CONTACTED', 'QUALIFIED', 'VIEWING_SCHEDULED', 'NEGOTIATING', 'WON / LOST'];
  p.push(sbox(40, y, 230, 90, 'Khách gửi form', ['Tư vấn · Xem nhà · Bảng giá', 'POST /leads'], 'done', { center: true, showPill: false }));
  leads.forEach((status, i) => {
    const x = 310 + i * 180;
    const s = STATUS[i === 0 ? 'done' : 'plan'];
    p.push(
      `<rect x="${x}" y="${y + 25}" width="150" height="40" rx="20" fill="${s.fill}" stroke="${s.stroke}" stroke-width="1.5"${s.dash}/>`,
      `<text x="${x + 75}" y="${y + 50}" ${MONO} font-size="11.5" font-weight="700" fill="${s.text}" text-anchor="middle">${esc(status)}</text>`,
    );
    p.push(sarrow([[i === 0 ? 270 : x - 30, y + 45], [x, y + 45]], i <= 1 ? (i === 0 ? 'done' : 'plan') : 'plan'));
  });

  // D. Phát triển & triển khai
  y += 150;
  p.push(section(y, 'D. Quy trình phát triển và triển khai', 'Mỗi bước commit, push, PR, merge, migrate production và deploy đều cần người phụ trách duyệt. Chi tiết: sơ đồ Triển khai.'));
  y += 60;
  const steps = [
    ['Nhánh riêng', ['feature/… · fix/…', 'chore/…'], 'done'],
    ['Kiểm tra local', ['typecheck · lint', 'vitest'], 'done'],
    ['Commit', ['Conventional', 'Commits'], 'done'],
    ['Push + PR', ['PR thủ công', 'CI: dự kiến'], 'done'],
    ['Migrate', ['prisma migrate deploy', '(thủ công)'], 'done'],
    ['Nạp dữ liệu', ['seed:website-*', '(chạy thử trước)'], 'done'],
    ['Deploy', ['Docker + Nginx', 'chưa chạy thử'], 'wip'],
  ];
  steps.forEach(([title, lines, status], i) => {
    const x = 40 + i * 222;
    p.push(sbox(x, y, 180, 112, title, lines, status, { center: true }));
    if (i < steps.length - 1) p.push(arrow(x + 180, y + 56, x + 222, y + 56));
  });
  return svgDoc(1600, y + 150, p.join('\n'), 'Workflow Asteria Property');
}

// ---------------------------------------------------------------------------------------------
// 6. Kiến trúc hệ thống
// ---------------------------------------------------------------------------------------------

function renderSystemArchitecture({ modules, tables, migrations }) {
  const X0 = 110;
  const W = 1450;
  const p = [
    header('Kiến trúc hệ thống · Asteria Property', 'Người dùng → giao diện → API NestJS (modular monolith) → dữ liệu. Trạng thái module backend đọc từ thư mục apps/api/src/modules (thư mục chưa có code = dự kiến).'),
    legend(40, 98),
  ];
  const band = (y, h, label) =>
    `<rect x="40" y="${y - 14}" width="${W + 84}" height="${h + 28}" rx="12" fill="#f8fafc" stroke="#e2e8f0"/>` +
    `<text transform="translate(${74} ${y + h / 2}) rotate(-90)" ${FONT} font-size="14" font-weight="700" fill="${NAVY}" text-anchor="middle" letter-spacing="0.04em">${esc(label)}</text>`;
  const cols = (n, gap) => {
    const w = (W - gap * (n - 1)) / n;
    return Array.from({ length: n }, (_, i) => ({ x: X0 + i * (w + gap), w }));
  };

  // Hàng 1: người dùng
  const yU = 200;
  const hU = 100;
  const cu = cols(3, 26);
  p.push(
    band(yU, hU, 'NGƯỜI DÙNG'),
    sbox(cu[0].x, yU, cu[0].w, hU, 'Khách', ['Xem tin, dự án, trang quận', 'Gửi form tư vấn / xem nhà / bảng giá'], 'done'),
    sbox(cu[1].x, yU, cu[1].w, hU, 'Thành viên (MEMBER)', ['API: đăng ký, đăng nhập, đăng tin, gửi duyệt', 'Chưa có giao diện Member Dashboard'], 'wip'),
    sbox(cu[2].x, yU, cu[2].w, hU, 'Nhân viên & Quản trị', ['API: kiểm duyệt tin, xem lead, xem role', 'Chưa có Admin Dashboard'], 'wip'),
  );

  // Hàng 2: frontend
  const yF = 370;
  const hF = 118;
  const cf = cols(4, 20);
  p.push(
    band(yF, hF, 'GIAO DIỆN'),
    sbox(cf[0].x, yF, cf[0].w, hF, 'Website tĩnh · dist/', ['9 trang HTML/CSS/JS đang chạy', '*-api.js gọi API; API lỗi/chậm mới dùng dữ liệu tĩnh', { text: 'tools/preview-server.mjs · :4173', mono: true }], 'done'),
    sbox(cf[1].x, yF, cf[1].w, hF, 'apps/web · Next.js', ['Khách + Member Dashboard', 'Mới có layout.tsx, page.tsx', 'chưa gọi API'], 'wip'),
    sbox(cf[2].x, yF, cf[2].w, hF, 'apps/admin · React + Vite', ['Duyệt tin, CRM, nhân sự, hoa hồng', 'Mới có package.json, tsconfig.json'], 'plan'),
    sbox(cf[3].x, yF, cf[3].w, hF, 'packages/*', ['contracts, api-client, ui, utils, config', 'Đã khai báo; API chưa import', 'config: tsconfig.base.json (đang dùng)'], 'wip'),
  );

  // Hàng 3: backend
  const yB = 560;
  const hCross = 70;
  const maxSubs = Math.max(...modules.map((m) => m.subs.length));
  const hM = 72 + maxSubs * 17;
  const hB = hCross + 14 + hM;
  p.push(
    band(yB, hB, 'BACKEND · NestJS'),
    sbox(X0, yB, W, hCross, 'API NestJS /api/v1 · lớp dùng chung', [
      'AuthGuard (JWT access token) → RolesGuard (@Roles) → PermissionsGuard (@RequirePermissions) · Zod (StandardSchemaValidationPipe) · ThrottlerGuard (bộ nhớ trong) · CORS · AllExceptionsFilter · Swagger tắt ở production',
    ], 'done'),
  );
  const cm = cols(modules.length, 12);
  modules.forEach((m, i) => {
    const counted = m.subs.filter((s) => s.name !== 'shared');
    const done = counted.filter((s) => s.implemented).length;
    const status = done === 0 ? 'plan' : done === counted.length ? 'done' : 'wip';
    const lines = m.subs.map((s) => ({
      text: `${s.implemented ? '✓' : '○'} ${s.name}`,
      mono: true,
      color: s.implemented ? '#15803d' : '#94a3b8',
      bold: s.implemented,
    }));
    p.push(sbox(cm[i].x, yB + hCross + 14, cm[i].w, hM, m.context, [{ text: `${done}/${counted.length} module có code`, color: '#475569' }, ...lines], status, { pillBelow: true }));
  });

  // Hàng 4: dữ liệu và dịch vụ ngoài
  const yD = yB + hB + 70;
  const hD = 118;
  p.push(
    band(yD, hD, 'DỮ LIỆU'),
    sbox(cf[0].x, yD, cf[0].w, hD, 'Supabase PostgreSQL', [`${tables} bảng, ${migrations} migration trong repo`, 'Prisma 7 + adapter-pg, SSL + CA riêng', 'RLS 25/25 bảng; Data API không đọc/ghi được'], 'done'),
    sbox(cf[1].x, yD, cf[1].w, hD, 'Lưu trữ ảnh / media', ['Supabase Storage, bucket listing-media riêng tư', 'URL ký 1 giờ; ảnh WebP, bỏ GPS/EXIF', 'Lỗi Storage → 503, không tạo ảnh mồ côi'], 'done'),
    sbox(cf[2].x, yD, cf[2].w, hD, 'Email · Resend', ['OTP đăng ký / đăng nhập / quên mật khẩu', 'REST API qua fetch; hạn mức ngày/tháng', 'Chờ khóa API + domain đã xác minh'], 'wip'),
    sbox(cf[3].x, yD, cf[3].w, hD, 'Redis', ['Khai báo trong docker-compose', 'API chưa dùng (rate limit lưu', 'trong bộ nhớ của tiến trình)'], 'plan'),
  );

  // Mũi tên giữa các hàng
  const gap1 = [yU + hU + 14, yF - 14];
  const gap2 = [yF + hF + 14, yB - 14];
  const gap3 = [yB + hB + 14, yD - 14];
  p.push(
    sarrow([[cf[0].x + 200, gap1[0]], [cf[0].x + 200, gap1[1]]], 'done', 'duyệt web'),
    sarrow([[cf[1].x + 200, gap1[0]], [cf[1].x + 200, gap1[1]]], 'plan', 'dự kiến'),
    sarrow([[cf[2].x + 200, gap1[0]], [cf[2].x + 200, gap1[1]]], 'plan', 'dự kiến'),
    sarrow([[cf[0].x + 200, gap2[0]], [cf[0].x + 200, gap2[1]]], 'done', 'fetch /api/v1 (timeout 4s)'),
    sarrow([[cf[1].x + 200, gap2[0]], [cf[1].x + 200, gap2[1]]], 'plan', 'dự kiến'),
    sarrow([[cf[2].x + 200, gap2[0]], [cf[2].x + 200, gap2[1]]], 'plan', 'dự kiến'),
    sarrow([[cf[0].x + 200, gap3[0]], [cf[0].x + 200, gap3[1]]], 'done', 'Prisma'),
    sarrow([[cf[1].x + 200, gap3[0]], [cf[1].x + 200, gap3[1]]], 'plan', 'dự kiến'),
    sarrow([[cf[2].x + 200, gap3[0]], [cf[2].x + 200, gap3[1]]], 'wip', 'EmailSender (HTTPS)'),
    sarrow([[cf[3].x + 200, gap3[0]], [cf[3].x + 200, gap3[1]]], 'plan', 'dự kiến'),
  );
  return svgDoc(1600, yD + hD + 50, p.join('\n'), 'Kiến trúc hệ thống Asteria Property');
}

// ---------------------------------------------------------------------------------------------
// 7. Use case
// ---------------------------------------------------------------------------------------------

/**
 * `eps`: endpoint phải tồn tại trong controller. `empty`: module phải còn trống (chưa có code).
 * Nếu code thay đổi mà danh sách này chưa cập nhật, lệnh sinh sẽ báo lỗi thay vì vẽ sai.
 */
const USE_CASES = [
  {
    actor: 'Khách vãng lai',
    note: ['Không cần đăng nhập'],
    cases: [
      ['Xem tin theo danh mục', 'GET /listings', 'done', { eps: ['GET /listings'] }],
      ['Xem tin theo quận', 'GET /districts/:district/listings', 'done', { eps: ['GET /districts/:district/listings'] }],
      ['Xem dự án & tin Độc quyền', 'GET /projects · /collections', 'done', { eps: ['GET /projects', 'GET /collections/:collection'] }],
      ['Gửi form tư vấn / xem nhà', 'POST /leads', 'done', { eps: ['POST /leads'] }],
      ['Đọc tin tức do doanh nghiệp đăng', 'GET /content/articles (+ dữ liệu tĩnh)', 'wip', { eps: ['GET /content/articles', 'GET /content/articles/:slug'] }],
      ['Báo cáo tin vi phạm', 'POST /listings/:slug/reports', 'wip', { eps: ['POST /listings/:slug/reports'] }],
      ['Thông tin liên hệ doanh nghiệp', 'GET /settings/public', 'wip', { eps: ['GET /settings/public'] }],
      ['Xem chi tiết tin theo slug', 'GET /listings/:slug', 'wip', { eps: ['GET /listings/:slug'] }],
      ['Tra cứu danh mục, khu vực', 'GET /categories · /locations', 'wip', { eps: ['GET /categories', 'GET /locations'] }],
      ['Xem chi tiết dự án', 'GET /projects/:slug', 'wip', { eps: ['GET /projects/:slug'] }],
      ['Đăng ký bằng email + mã OTP', 'POST /auth/email/register · verify', 'wip', { eps: ['POST /auth/email/register', 'POST /auth/email/verify', 'POST /auth/email/otp', 'POST /auth/register'] }],
      ['Đăng ký bằng SĐT + OTP', 'POST /auth/phone/register · verify', 'wip', { eps: ['POST /auth/phone/register', 'POST /auth/phone/verify', 'POST /auth/phone/otp'] }],
    ],
  },
  {
    actor: 'Thành viên',
    note: ['Role MEMBER', '(chủ nhà / môi giới)'],
    cases: [
      ['Xác minh email (tài khoản cũ)', 'POST /me/email/otp · /me/email/verify', 'wip', { eps: ['POST /me/email/otp', 'POST /me/email/verify', 'POST /auth/verify-email', 'POST /auth/resend-verification'] }],
      ['Đăng nhập bằng mã email', 'POST /auth/email/login-otp', 'wip', { eps: ['POST /auth/email/login-otp'] }],
      ['Đăng nhập email/SĐT + mật khẩu', 'POST /auth/login · khóa 5 lần sai', 'wip', { eps: ['POST /auth/login', 'POST /auth/logout', 'POST /auth/refresh', 'POST /auth/logout-all', 'GET /auth/me'] }],
      ['Đăng nhập bằng SĐT', 'mật khẩu hoặc OTP · khóa 5 lần sai', 'wip', { eps: ['POST /auth/phone/login', 'POST /auth/phone/login-otp'] }],
      ['Quên mật khẩu qua mã email', 'POST /auth/email/reset-password', 'wip', { eps: ['POST /auth/email/reset-password', 'POST /auth/forgot-password', 'POST /auth/reset-password'] }],
      ['Quên mật khẩu qua OTP', 'POST /auth/phone/reset-password', 'wip', { eps: ['POST /auth/phone/reset-password'] }],
      ['Hồ sơ của tôi', 'GET · PATCH /me/profile', 'wip', { eps: ['GET /me/profile', 'PATCH /me/profile', 'POST /me/deletion-request'] }],
      ['Đổi SĐT, đổi mật khẩu', 'POST /me/phone · /me/password', 'wip', { eps: ['POST /me/phone/otp', 'POST /me/phone', 'POST /me/password'] }],
      ['Quản lý phiên đăng nhập', 'GET · DELETE /auth/sessions', 'wip', { eps: ['GET /auth/sessions', 'DELETE /auth/sessions/:sessionId'] }],
      ['Tạo, sửa tin (revision)', 'POST · PATCH /me/listings', 'wip', { eps: ['POST /me/listings', 'PATCH /me/listings/:listingId', 'GET /me/listings', 'GET /me/listings/:listingId'] }],
      ['Gửi tin đi duyệt', 'POST /me/listings/:id/submit', 'wip', { eps: ['POST /me/listings/:listingId/submit'] }],
      ['Lưu trữ tin', 'POST /me/listings/:id/archive', 'wip', { eps: ['POST /me/listings/:listingId/archive'] }],
      ['Tải ảnh tin đăng (3–20 ảnh)', 'POST /me/listings/:id/media', 'wip', { eps: ['POST /me/listings/:listingId/media', 'DELETE /me/listings/:listingId/media/:mediaId'] }],
      ['Chọn vị trí trên bản đồ', 'GET /geocoding/search · /reverse', 'wip', { eps: ['GET /geocoding/search', 'GET /geocoding/reverse'] }],
      ['Ẩn / hiện, gia hạn tin', 'POST /me/listings/:id/hide · /renew', 'wip', { eps: ['POST /me/listings/:listingId/hide', 'POST /me/listings/:listingId/unhide', 'POST /me/listings/:listingId/renew'] }],
      ['Lưu tin yêu thích', 'module favorites trống', 'plan', { empty: ['platform/favorites'] }],
      ['Nhận thông báo kết quả duyệt', 'GET /me/notifications', 'wip', { eps: ['GET /me/notifications', 'POST /me/notifications/read'] }],
    ],
  },
  {
    actor: 'Nhân viên kiểm duyệt',
    note: ['Quyền real_estate.listings', '.moderate (hiện cấp cho', 'ADMIN, SUPER_ADMIN)'],
    cases: [
      ['Xem hàng chờ kiểm duyệt', 'GET /moderation/revisions', 'wip', { eps: ['GET /moderation/revisions'] }],
      ['Xem chi tiết bản chờ duyệt', 'GET …/revisions/:revisionId', 'wip', { eps: ['GET /moderation/revisions/:revisionId'] }],
      ['Duyệt tin (checklist đủ mục)', 'POST …/:revisionId/approve', 'wip', { eps: ['POST /moderation/revisions/:revisionId/approve'] }],
      ['Từ chối / yêu cầu sửa', 'POST …/reject · request-changes', 'wip', { eps: ['POST /moderation/revisions/:revisionId/reject', 'POST /moderation/revisions/:revisionId/request-changes'] }],
    ],
  },
  {
    actor: 'Quản trị',
    note: ['Role ADMIN, SUPER_ADMIN'],
    cases: [
      ['Xem danh sách role', 'GET /identity/roles', 'wip', { eps: ['GET /identity/roles'] }],
      ['Xem danh sách lead', 'GET /crm/leads', 'wip', { eps: ['GET /crm/leads'] }],
      ['Phân công lead cho Sales', 'POST /crm/leads/:id/assign', 'wip', { eps: ['POST /crm/leads/:leadId/assign', 'POST /crm/leads'] }],
      ['Thống kê xử lý lead', 'GET /crm/stats', 'wip', { eps: ['GET /crm/stats'] }],
      ['Xem, khóa / mở khóa tài khoản', 'GET /admin/users · …/suspend', 'wip', { eps: ['GET /admin/users', 'POST /admin/users/:userId/suspend', 'POST /admin/users/:userId/reactivate'] }],
      ['Bảng quản lý mọi tin', 'GET /admin/listings', 'wip', { eps: ['GET /admin/listings'] }],
      ['Tạo nhân viên, đổi role', 'POST /admin/users/staff · …/role', 'wip', { eps: ['POST /admin/users/staff', 'POST /admin/users/:userId/role'] }],
      ['Bài viết website', 'GET · POST · PATCH /admin/articles', 'wip', { eps: ['GET /admin/articles', 'POST /admin/articles', 'PATCH /admin/articles/:id', 'POST /admin/articles/:id/status'] }],
      ['Xử lý báo cáo vi phạm', 'GET /admin/abuse-reports', 'wip', { eps: ['GET /admin/abuse-reports', 'POST /admin/abuse-reports/:id/resolve'] }],
      ['Gửi thông báo', 'POST /admin/notifications', 'wip', { eps: ['GET /admin/notifications', 'POST /admin/notifications'] }],
      ['Cài đặt vận hành', 'GET · PUT /admin/settings', 'wip', { eps: ['GET /admin/settings', 'PUT /admin/settings/:key', 'DELETE /admin/settings/:key'] }],
      ['Quản lý phòng ban, nhân sự', 'module organization trống', 'plan', { empty: ['organization/departments', 'organization/employees', 'organization/teams'] }],
      ['Kết quả giao dịch (deal)', 'GET /crm/deals', 'wip', { eps: ['GET /crm/deals', 'PATCH /crm/deals/:dealId'] }],
      ['Hoa hồng chia cho Sales', 'brokerage/commissions trống', 'plan', { empty: ['brokerage/commissions'] }],
      ['Số liệu tổng quan', 'GET /admin/overview', 'wip', { eps: ['GET /admin/overview'] }],
      ['Nhật ký audit lưu DB', 'GET /admin/audit-logs', 'wip', { eps: ['GET /admin/audit-logs'] }],
    ],
  },
  {
    actor: 'Sales',
    note: ['EMPLOYEE: crm.leads.work', 'TEAM_LEAD: + phân công,', 'thống kê (migration chờ duyệt)'],
    cases: [
      ['Lead của tôi · Kanban', 'GET /crm/leads · /crm/board', 'wip', { eps: ['GET /crm/leads', 'GET /crm/board', 'GET /crm/leads/:leadId'] }],
      ['Cập nhật tiến độ lead', 'POST /crm/leads/:id/status', 'wip', { eps: ['POST /crm/leads/:leadId/status'] }],
      ['Ghi chú, cuộc gọi chăm sóc', 'POST …/activities', 'wip', { eps: ['POST /crm/leads/:leadId/activities'] }],
      ['Hẹn lịch xem nhà', 'POST …/appointments', 'wip', { eps: ['POST /crm/leads/:leadId/appointments', 'GET /crm/appointments', 'PATCH /crm/appointments/:appointmentId'] }],
      ['Đặt cọc, chốt giao dịch', 'POST …/deals', 'wip', { eps: ['POST /crm/leads/:leadId/deals'] }],
    ],
  },
];

function renderUseCase({ keys, moduleImplemented }) {
  for (const lane of USE_CASES) {
    for (const [label, , status, check] of lane.cases) {
      for (const key of check.eps ?? []) {
        if (!keys.has(key)) throw new Error(`Use case "${label}": không có endpoint ${key}`);
      }
      for (const path of check.empty ?? []) {
        if (moduleImplemented(path)) throw new Error(`Use case "${label}": module ${path} đã có code, cần cập nhật trạng thái`);
      }
      if (status === 'plan' && check.eps?.length) throw new Error(`Use case "${label}": có endpoint nhưng ghi dự kiến`);
    }
  }
  const PER_ROW = 5;
  const PW = 236;
  const PH = 54;
  const GAP = 12;
  const X0 = 320;
  const p = [
    header('Use case · Asteria Property', 'Chức năng của từng đối tượng sử dụng. Mỗi chức năng ghi endpoint hoặc module tương ứng; lệnh sinh kiểm tra endpoint có trong controller và module dự kiến còn trống.'),
    legend(40, 98),
  ];
  let y = 196;
  for (const lane of USE_CASES) {
    const rows = Math.ceil(lane.cases.length / PER_ROW);
    const h = Math.max(rows * (PH + GAP) - GAP + 36, 70 + 46 + lane.note.length * 15 + 20);
    p.push(`<rect x="30" y="${y}" width="1540" height="${h}" rx="12" fill="#ffffff" stroke="#e2e8f0"/>`);
    const cx = 110;
    const cy = y + Math.min(h / 2, 70) - 8;
    p.push(
      `<g stroke="${NAVY}" stroke-width="2" fill="none"><circle cx="${cx}" cy="${cy - 22}" r="9"/><path d="M${cx} ${cy - 13}V${cy + 10}M${cx - 14} ${cy - 4}H${cx + 14}M${cx} ${cy + 10}L${cx - 11} ${cy + 26}M${cx} ${cy + 10}L${cx + 11} ${cy + 26}"/></g>`,
      `<text x="${cx}" y="${cy + 46}" ${FONT} font-size="14" font-weight="700" fill="${NAVY}" text-anchor="middle">${esc(lane.actor)}</text>`,
      ...lane.note.map((line, i) => `<text x="${cx}" y="${cy + 64 + i * 15}" ${FONT} font-size="11.5" fill="#64748b" text-anchor="middle">${esc(line)}</text>`),
    );
    const at = (i) => [X0 + (i % PER_ROW) * (PW + GAP), y + 18 + Math.floor(i / PER_ROW) * (PH + GAP)];
    lane.cases.forEach((_, i) => {
      const [x, py] = at(i);
      p.push(`<path d="M${215} ${cy}C${260} ${cy}, ${x - 40} ${py + PH / 2}, ${x} ${py + PH / 2}" fill="none" stroke="#cbd5e1" stroke-width="1"/>`);
    });
    lane.cases.forEach(([label, sub, status], i) => {
      const s = STATUS[status];
      const [x, py] = at(i);
      p.push(
        `<rect x="${x}" y="${py}" width="${PW}" height="${PH}" rx="${PH / 2}" fill="${s.fill}" stroke="${s.stroke}" stroke-width="1.6"${s.dash}/>`,
        `<text x="${x + PW / 2}" y="${py + 23}" ${FONT} font-size="12.5" font-weight="700" fill="${s.text}" text-anchor="middle">${esc(label)}</text>`,
        `<text x="${x + PW / 2}" y="${py + 40}" ${MONO} font-size="10.5" fill="${status === 'plan' ? '#94a3b8' : '#1d4ed8'}" text-anchor="middle">${esc(sub)}</text>`,
      );
    });
    y += h + 18;
  }
  return svgDoc(1600, y + 30, p.join('\n'), 'Use case Asteria Property');
}

// ---------------------------------------------------------------------------------------------
// 8. Sơ đồ tuần tự (xác thực, đăng tin)
// ---------------------------------------------------------------------------------------------

function sequence({ title, subtitle, lanes, steps, keys }) {
  const width = 1600;
  const p = [header(title, subtitle), legend(40, 98)];
  const laneX = new Map(lanes.map((l) => [l.key, l.x]));
  const TOP = 196;
  lanes.forEach((l) => {
    p.push(sbox(l.x - 105, TOP, 210, 58, l.title, [l.sub], l.status, { center: true, showPill: false }));
  });
  const body = [];
  let y = TOP + 96;
  for (const step of steps) {
    if (step.ep && !keys.has(step.ep)) throw new Error(`${title}: không có endpoint ${step.ep}`);
    if (step.phase) {
      y += 8;
      body.push(
        `<rect x="30" y="${y - 22}" width="${width - 60}" height="32" rx="6" fill="#eef2f7"/>`,
        `<text x="44" y="${y}" ${FONT} font-size="15" font-weight="700" fill="${NAVY}">${esc(step.phase)}</text>`,
        step.status ? pill(52 + step.phase.length * 8.2, y - 14, step.status) : '',
      );
      y += 44;
      continue;
    }
    if (step.note) {
      const [a, b] = step.span.map((k) => laneX.get(k));
      const s = STATUS[step.status ?? 'done'];
      const tone = step.tone === 'warn' ? { fill: '#fef2f2', stroke: '#b91c1c' } : { fill: s.fill, stroke: s.stroke };
      const h = step.note.length * 17 + 14;
      const noteWidth = Math.max(b - a + 190, Math.max(...step.note.map((l) => l.length)) * 6.9 + 30);
      body.push(`<rect x="${a - 95}" y="${y - 16}" width="${noteWidth}" height="${h}" rx="6" fill="${tone.fill}" stroke="${tone.stroke}" stroke-width="1.2"${step.status ? s.dash : ''}/>`);
      step.note.forEach((line, i) => {
        body.push(`<text x="${a - 83}" y="${y + 2 + i * 17}" ${FONT} font-size="12.5" fill="${NAVY}">${esc(line)}</text>`);
      });
      y += h + 16;
      continue;
    }
    const s = STATUS[step.status ?? 'done'];
    const x1 = laneX.get(step.from);
    const x2 = laneX.get(step.to);
    const color = step.status && step.status !== 'done' ? s.stroke : step.reply ? '#64748b' : NAVY;
    const dash = step.reply ? ' stroke-dasharray="6 5"' : step.status ? s.dash : '';
    const left = Math.min(x1, x2);
    body.push(
      `<path d="M${x1} ${y}L${x2 + (x2 > x1 ? -6 : 6)} ${y}" stroke="${color}" stroke-width="1.6" fill="none"${dash} marker-end="url(#arrow)"/>`,
      `<text x="${left + 14}" y="${y - 7}" ${step.mono ? MONO : FONT} font-size="12.5" font-weight="${step.reply ? 400 : 600}" fill="${step.reply ? '#475569' : NAVY}" ${HALO}>${esc(step.text)}</text>`,
    );
    if (step.sub) body.push(`<text x="${left + 14}" y="${y + 17}" ${FONT} font-size="11.5" fill="#64748b" ${HALO}>${esc(step.sub)}</text>`);
    y += step.sub ? 50 : 38;
  }
  const bottom = y + 10;
  lanes.forEach((l) => p.push(`<path d="M${l.x} ${TOP + 58}V${bottom}" stroke="#cbd5e1" stroke-width="1.4" stroke-dasharray="4 4"/>`));
  p.push(...body);
  return svgDoc(width, bottom + 30, p.join('\n'), title);
}

function renderAuthFlow({ keys }) {
  return sequence({
    keys,
    title: 'Xác thực & phân quyền · Asteria Property',
    subtitle: 'Đọc từ modules/identity. Kênh chính: email + mã OTP gửi qua Resend. Code và test xong; chờ áp migration identity_email_otp và cấu hình khóa Resend + domain gửi.',
    lanes: [
      { key: 'b', x: 150, title: 'Trình duyệt', sub: 'apps/web: /dang-ky · /dang-nhap', status: 'wip' },
      { key: 'c', x: 500, title: 'API · controller + guard', sub: '/api/v1/auth …', status: 'done' },
      { key: 's', x: 880, title: 'Service', sub: 'EmailAuth · Login · Otp · Session', status: 'done' },
      { key: 'd', x: 1210, title: 'PostgreSQL', sub: 'users · otp_challenges · sessions', status: 'done' },
      { key: 'e', x: 1460, title: 'EmailSender · Resend', sub: 'hạn mức ngày / tháng', status: 'wip' },
    ],
    steps: [
      { phase: '1. Đăng ký (bước 1: thông tin)', status: 'wip' },
      { from: 'b', to: 'c', text: 'POST /auth/email/register {fullName, email, phone, password, confirmPassword, acceptTerms}', ep: 'POST /auth/email/register', sub: 'Công khai · giới hạn tần suất theo IP' },
      { from: 'c', to: 's', text: 'EmailAuthService.register', sub: 'email/SĐT của tài khoản đã xác minh → 409 AUTH_ACCOUNT_EXISTS (field=email|phone)' },
      { from: 's', to: 'd', text: 'users PENDING_VERIFICATION + role MEMBER; otp_challenges (HMAC của mã)', sub: 'tài khoản chưa xác minh: ghi đè; số điện thoại KHÔNG được đánh dấu đã xác minh' },
      { from: 's', to: 'e', text: 'OTP_REGISTER (6 số, 5 phút)', sub: 'hết hạn mức → 503 EMAIL_QUOTA_EXCEEDED; gửi lỗi → 503, xóa mã', status: 'wip' },
      { from: 'c', to: 'b', text: '202 {resendAfterSeconds, expiresInSeconds} — không bao giờ chứa mã', reply: true },
      { phase: '2. Đăng ký (bước 2: mã email)', status: 'wip' },
      { from: 'b', to: 'c', text: 'POST /auth/email/verify {email, code, password}', ep: 'POST /auth/email/verify', sub: 'gửi lại: POST /auth/email/otp (sau 60 giây; mã cũ mất hiệu lực)' },
      { from: 's', to: 'd', text: 'giữ lượt nguyên tử (≤ 5) → so HMAC → dùng mã 1 lần → email_verified_at, ACTIVE', sub: 'chỉ kích hoạt khi mật khẩu khớp mật khẩu đang chờ (chặn đăng ký đè)' },
      { from: 's', to: 'e', text: 'WELCOME', status: 'wip' },
      { from: 'c', to: 'b', text: '200 access token + cookie refresh (HttpOnly)', reply: true },
      { phase: '3. Đăng nhập', status: 'wip' },
      { from: 'b', to: 'c', text: 'POST /auth/login {identifier: email | SĐT, password, rememberMe}', ep: 'POST /auth/login', sub: 'sai 5 lần → khóa mật khẩu 15 phút' },
      { from: 'b', to: 'c', text: 'POST /auth/email/otp {LOGIN} → POST /auth/email/login-otp {email, code}', ep: 'POST /auth/email/login-otp', sub: 'chỉ email đã xác minh, tài khoản ACTIVE; vẫn dùng được khi đang bị khóa mật khẩu' },
      { note: ['Lỗi: 401 AUTH_INVALID_CREDENTIALS · 403 AUTH_EMAIL_NOT_VERIFIED · 403 AUTH_ACCOUNT_DISABLED · 400 OTP_INVALID'], span: ['c', 's'], tone: 'warn' },
      { from: 's', to: 'd', text: 'tạo sessions (token family mới)', sub: 'lưu bản băm của refresh token' },
      { phase: '4. Gọi API cần đăng nhập / quyền', status: 'wip' },
      { from: 'b', to: 'c', text: 'Authorization: Bearer <access token>', sub: 'vd. /me/listings, /moderation/revisions, /crm/leads' },
      { note: ['AuthGuard (JWT + session còn hiệu lực) → RolesGuard (@Roles) → PermissionsGuard (@RequirePermissions)', 'Lỗi: 401 AUTH_UNAUTHENTICATED | AUTH_TOKEN_INVALID | AUTH_SESSION_REVOKED · 403 khi thiếu role/quyền'], span: ['c', 's'] },
      { phase: '5. Làm mới token, đăng xuất, phiên', status: 'wip' },
      { from: 'b', to: 'c', text: 'POST /auth/refresh (cookie gửi tự động)', ep: 'POST /auth/refresh', sub: 'xoay vòng; token cũ bị dùng lại → thu hồi cả family' },
      { from: 'b', to: 'c', text: 'POST /auth/logout · /auth/logout-all · DELETE /auth/sessions/:sessionId', ep: 'POST /auth/logout-all' },
      { phase: '6. Quên mật khẩu', status: 'wip' },
      { from: 'b', to: 'c', text: 'POST /auth/email/otp {RESET_PASSWORD}', ep: 'POST /auth/email/otp', sub: '202 giống nhau dù email có tài khoản hay không (mã giả, không gửi)' },
      { from: 'b', to: 'c', text: 'POST /auth/email/reset-password {email, code, password, confirmPassword}', ep: 'POST /auth/email/reset-password' },
      { from: 's', to: 'd', text: 'hash Argon2 mới + thu hồi mọi session (PASSWORD_RESET)' },
      { from: 's', to: 'e', text: 'PASSWORD_CHANGED', status: 'wip' },
      { phase: 'Dự kiến', status: 'plan' },
      { note: ['Nhà cung cấp SMS thật (luồng /auth/phone/* giữ nguyên, production đang tắt)', 'Admin gán role cho nhân viên (quyền identity.roles.assign đã có trong DB, chưa có API)'], span: ['b', 'e'], status: 'plan' },
    ],
  });
}

function renderListingSequence({ keys }) {
  return sequence({
    keys,
    title: 'Đăng tin → kiểm duyệt → công khai · Asteria Property',
    subtitle: 'Đọc từ real-estate/listings và moderation (listing-state.ts). Backend + test đã xong; chưa có giao diện Member/Admin. Tin trên website hiện được nạp bằng seed (catalog-import), chưa qua luồng này.',
    lanes: [
      { key: 'm', x: 130, title: 'Thành viên', sub: 'role MEMBER', status: 'wip' },
      { key: 'n', x: 350, title: 'Nhân viên kiểm duyệt', sub: 'real_estate.listings.moderate', status: 'wip' },
      { key: 'k', x: 570, title: 'Khách', sub: 'không đăng nhập', status: 'done' },
      { key: 'a', x: 830, title: 'API NestJS', sub: 'controller + guard', status: 'done' },
      { key: 's', x: 1120, title: 'Logic nghiệp vụ', sub: 'listing-state · checklist', status: 'done' },
      { key: 'd', x: 1430, title: 'PostgreSQL', sub: 'listings · listing_revisions', status: 'done' },
    ],
    steps: [
      { phase: '1. Tạo tin nháp', status: 'wip' },
      { from: 'm', to: 'a', text: 'POST /me/listings', ep: 'POST /me/listings', sub: 'loại giao dịch, danh mục, khu vực, nội dung' },
      { from: 'a', to: 's', text: 'danh mục cho phép loại giao dịch? khu vực hợp lệ?', sub: 'lỗi: CATEGORY_NOT_AVAILABLE · TRANSACTION_TYPE_NOT_ALLOWED · LOCATION_NOT_AVAILABLE' },
      { from: 's', to: 'd', text: 'tạo listings (DRAFT) + listing_revisions #1 (DRAFT)' },
      { from: 'a', to: 'm', text: 'tin nháp', reply: true },
      { phase: '2. Sửa tin', status: 'wip' },
      { from: 'm', to: 'a', text: 'PATCH /me/listings/:listingId', ep: 'PATCH /me/listings/:listingId' },
      { note: ['Revision DRAFT → sửa trực tiếp · revision đã có quyết định → tạo revision mới (bản công khai cũ vẫn hiển thị)', 'Revision đang SUBMITTED → 409 REVISION_LOCKED · tin ARCHIVED → LISTING_INVALID_STATE'], span: ['a', 'd'] },
      { phase: '3. Gửi duyệt', status: 'wip' },
      { from: 'm', to: 'a', text: 'POST /me/listings/:listingId/submit', ep: 'POST /me/listings/:listingId/submit' },
      { from: 'a', to: 's', text: 'đủ trường bắt buộc?', sub: 'thiếu → LISTING_INCOMPLETE (kèm danh sách trường)' },
      { from: 's', to: 'd', text: 'revision SUBMITTED · listing PENDING_REVIEW', sub: 'tin đang công khai giữ PUBLISHED cho tới khi bản mới được duyệt' },
      { phase: '4. Kiểm duyệt', status: 'wip' },
      { from: 'n', to: 'a', text: 'GET /moderation/revisions · GET …/:revisionId', ep: 'GET /moderation/revisions/:revisionId', sub: 'hàng chờ và chi tiết bản chờ duyệt' },
      { from: 'n', to: 'a', text: 'POST …/:revisionId/approve {checklist}', ep: 'POST /moderation/revisions/:revisionId/approve' },
      { from: 'a', to: 's', text: 'không tự duyệt tin của mình · checklist phải đủ mục', sub: 'lỗi: MODERATION_SELF_REVIEW · MODERATION_ALREADY_DECIDED' },
      { from: 's', to: 'd', text: 'moderation_decisions + revision APPROVED + bản cũ SUPERSEDED', sub: 'listing PUBLISHED, tạo slug, published_at, current_approved_revision_id' },
      { from: 'n', to: 'a', text: 'hoặc POST …/reject · …/request-changes', ep: 'POST /moderation/revisions/:revisionId/request-changes', sub: 'reasonCode, memberFeedback (gửi Member), internalNote (nội bộ)' },
      { from: 's', to: 'd', text: 'revision + listing REJECTED / CHANGES_REQUESTED', sub: 'tin đã có bản duyệt trước đó vẫn PUBLISHED; Member sửa và gửi lại (bước 2–3)' },
      { phase: '5. Công khai', status: 'done' },
      { from: 'k', to: 'a', text: 'GET /listings · GET /listings/:slug', ep: 'GET /listings/:slug', sub: 'website đang gọi GET /listings; chi tiết theo slug chưa dùng' },
      { from: 'a', to: 's', text: 'chỉ tin PUBLISHED có bản đã duyệt' },
      { from: 'a', to: 'k', text: 'nội dung bản đã duyệt, không có tên / số điện thoại chủ nhà, địa chỉ đầy đủ', reply: true },
      { phase: '6. Lưu trữ', status: 'wip' },
      { from: 'm', to: 'a', text: 'POST /me/listings/:listingId/archive', ep: 'POST /me/listings/:listingId/archive' },
      { from: 's', to: 'd', text: 'listing ARCHIVED (không được khi đang chờ duyệt)' },
      { phase: 'Dự kiến', status: 'plan' },
      { note: ['Tải ảnh/video cho tin (module media) · thông báo kết quả duyệt cho Member (module notifications)', 'Giao diện Member Dashboard (apps/web) và Admin Dashboard duyệt tin (apps/admin)'], span: ['m', 'd'], status: 'plan' },
    ],
  });
}

// ---------------------------------------------------------------------------------------------
// 9. API (sinh hoàn toàn từ controller)
// ---------------------------------------------------------------------------------------------

function renderApi({ endpoints }) {
  const METHOD_COLOR = { GET: '#2563eb', POST: '#15803d', PATCH: '#b45309', PUT: '#b45309', DELETE: '#b91c1c' };
  const ROW = 40;
  const p = [
    header('API · Asteria Property', `Sinh từ ${new Set(endpoints.map((e) => e.file)).size} controller trong apps/api/src/modules · ${endpoints.length} endpoint · tiền tố ${API_PREFIX}. "Đã triển khai" = website đang gọi; "Đang phát triển" = có code + test, chưa có giao diện gọi.`),
    legend(40, 98),
  ];
  let y = 200;
  const cols = [
    [40, 'Method'],
    [120, 'Đường dẫn · mô tả (ApiOperation)'],
    [640, 'Truy cập'],
    [1010, 'Website đang dùng'],
    [1420, 'Trạng thái'],
  ];
  p.push(...cols.map(([x, t]) => `<text x="${x}" y="${y}" ${FONT} font-size="12.5" font-weight="700" fill="#64748b">${esc(t)}</text>`));
  y += 14;
  const order = ['real-estate', 'crm', 'identity', 'platform'];
  const contexts = [...new Set(endpoints.map((e) => e.context))].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  for (const context of contexts) {
    p.push(`<rect x="30" y="${y}" width="1540" height="28" rx="6" fill="${NAVY}"/>`, `<text x="44" y="${y + 19}" ${FONT} font-size="13.5" font-weight="700" fill="#ffffff">${esc(context)}</text>`);
    y += 34;
    endpoints
      .filter((e) => e.context === context)
      .forEach((e, i) => {
        if (i % 2 === 0) p.push(`<rect x="30" y="${y}" width="1540" height="${ROW}" fill="#f8fafc"/>`);
        const summary = e.summary.length > 72 ? `${e.summary.slice(0, 71)}…` : e.summary;
        p.push(
          `<rect x="40" y="${y + 9}" width="62" height="20" rx="4" fill="${METHOD_COLOR[e.method]}"/>`,
          `<text x="71" y="${y + 23}" ${MONO} font-size="11" font-weight="700" fill="#ffffff" text-anchor="middle">${e.method}</text>`,
          `<text x="120" y="${y + 17}" ${MONO} font-size="12" fill="${NAVY}">${esc(e.path)}</text>`,
          `<text x="120" y="${y + 33}" ${FONT} font-size="11" fill="#64748b">${esc(summary || `${e.module} · ${e.handler}()`)}</text>`,
          `<text x="640" y="${y + 17}" ${FONT} font-size="12" fill="${e.access === 'Công khai' ? '#15803d' : '#7c3aed'}">${esc(e.access)}</text>`,
          e.rateLimited ? `<text x="640" y="${y + 33}" ${FONT} font-size="11" fill="#64748b">giới hạn tần suất theo IP</text>` : '',
          `<text x="1010" y="${y + 24}" ${FONT} font-size="12" fill="${e.usedBy ? NAVY : '#94a3b8'}">${esc(e.usedBy ?? 'chưa có giao diện gọi')}</text>`,
          pill(1420, y + 11, e.status),
        );
        y += ROW;
      });
    y += 10;
  }
  return svgDoc(1600, y + 30, p.join('\n'), 'API Asteria Property');
}

// ---------------------------------------------------------------------------------------------
// 10. Triển khai
// ---------------------------------------------------------------------------------------------

function renderDeployment() {
  if (existsSync(join(ROOT, '.github/workflows'))) {
    throw new Error('Đã có .github/workflows: cập nhật sơ đồ triển khai (CI/CD không còn là dự kiến)');
  }
  const compose = readFileSync(join(ROOT, 'infrastructure/docker/docker-compose.yml'), 'utf8');
  for (const service of ['nginx', 'web', 'api', 'admin', 'postgres', 'redis']) {
    if (!new RegExp(`^  ${service}:`, 'm').test(compose)) throw new Error(`docker-compose.yml không còn service ${service}`);
  }
  const apiDockerfile = readFileSync(join(ROOT, 'infrastructure/docker/api.Dockerfile'), 'utf8');
  const apiBuilds = /\bbuild\b/.test(apiDockerfile.split(/\r?\n/).filter((l) => l.startsWith('RUN')).join('\n'));

  const p = [
    header('Kiến trúc triển khai · Asteria Property', 'Hiện tại chạy thủ công từ máy phát triển; cấu hình Docker + Nginx có sẵn nhưng chưa chạy thử; CI/CD, VPS và sao lưu là dự kiến (repo chưa có .github/workflows).'),
    legend(40, 98),
  ];
  let y = 210;
  p.push(section(y, 'Hiện tại', 'Mọi bước migrate, seed, commit, push đều chạy tay và cần người phụ trách duyệt.'));
  y += 56;
  p.push(
    sbox(40, y, 360, 150, 'Máy phát triển', ['pnpm + turbo, Node 22', { text: 'API dev: pnpm run dev → :4000', mono: true }, { text: 'node tools/preview-server.mjs → :4173', mono: true }, 'typecheck · oxlint · vitest chạy tay'], 'done'),
    sbox(460, y, 330, 150, 'GitHub', ['Repo + nhánh feature/fix/chore', 'Pull Request tạo thủ công', 'Chưa có GitHub Actions'], 'done'),
    sbox(850, y, 330, 150, 'Supabase', ['PostgreSQL production', 'prisma migrate deploy (thủ công)', 'seed:website-* (chạy thử, rồi --apply)', 'SSL, RLS bật, quyền Data API thu hồi'], 'done'),
    sbox(1230, y, 330, 150, 'Hosting tĩnh dist/', [{ text: '.openai/hosting.json → dist', mono: true }, 'Cấu hình có trong repo;', 'chưa xác minh đang chạy ở đâu'], 'wip'),
    sarrow([[400, y + 50], [460, y + 50]], 'done', 'git push', [403, y + 42]),
    sarrow([[220, y + 150], [220, y + 185], [1015, y + 185], [1015, y + 154]], 'done', 'prisma migrate deploy + seed (thủ công, có duyệt)', [440, y + 179]),
  );

  y += 240;
  p.push(section(y, 'Docker + Nginx (infrastructure/)', 'docker compose -f infrastructure/docker/docker-compose.yml up -d · mạng internal_network · chưa chạy thử', 'wip'));
  y += 56;
  const yc = y;
  p.push(
    `<rect x="30" y="${yc - 10}" width="1540" height="290" rx="12" fill="#ffffff" stroke="${STATUS.wip.stroke}" stroke-width="1.4"${STATUS.wip.dash}/>`,
    sbox(50, yc + 40, 240, 120, 'Người dùng', ['Trình duyệt', 'HTTP :80 (chưa có HTTPS)'], 'plan', { pillBelow: true }),
    sbox(350, yc + 20, 280, 170, 'nginx:alpine', [{ text: 'cổng 80', mono: true }, { text: '/          → web:3000', mono: true }, { text: '/api/      → api:4000', mono: true }, { text: '/api/docs  → 404', mono: true }, 'admin chưa được định tuyến'], 'wip', { pillBelow: true }),
    sbox(700, yc + 5, 300, 110, 'web · Next.js :3000', ['web.Dockerfile chưa có bước build', 'ứng dụng mới có khung'], 'wip', { pillBelow: true }),
    sbox(700, yc + 135, 300, 110, 'api · NestJS :4000', [apiBuilds ? 'api.Dockerfile có bước build' : 'api.Dockerfile chưa có bước build', 'TRUST_PROXY, SWAGGER_ENABLED=false'], 'wip', { pillBelow: true }),
    sbox(1060, yc + 5, 240, 110, 'admin', ['admin.Dockerfile (nginx tĩnh)', 'chưa có mã nguồn'], 'plan', { pillBelow: true }),
    sbox(1060, yc + 135, 240, 110, 'postgres:16-alpine', ['volume postgres_data', 'thay Supabase khi tự host'], 'wip', { pillBelow: true }),
    sbox(1340, yc + 135, 210, 110, 'redis:7-alpine', ['volume redis_data', 'API chưa dùng'], 'plan', { pillBelow: true }),
    sarrow([[290, yc + 100], [350, yc + 100]], 'plan'),
    sarrow([[630, yc + 70], [700, yc + 60]], 'wip'),
    sarrow([[630, yc + 140], [700, yc + 190]], 'wip'),
    sarrow([[1000, yc + 190], [1060, yc + 190]], 'wip'),
    sarrow([[850, yc + 245], [850, yc + 268], [1445, yc + 268], [1445, yc + 249]], 'plan', 'api → redis: dự kiến', [1250, yc + 262]),
  );

  y += 320;
  p.push(section(y, 'Dự kiến: CI/CD, VPS, sao lưu', 'Chưa có trong repo. Thứ tự giữ đúng quy tắc hiện tại: migration chạy trước API mới; deploy production chỉ khi được duyệt.', 'plan'));
  y += 56;
  const pipeline = [
    ['GitHub Actions · CI', ['khi mở PR / push', 'install → lint → typecheck', '→ test → build']],
    ['Build ảnh Docker', ['api, web, admin', 'đẩy lên registry']],
    ['prisma migrate deploy', ['chạy trước khi bật API mới', '(cần duyệt cho production)']],
    ['VPS: docker compose up', ['kéo ảnh mới', 'Nginx + HTTPS']],
    ['Kiểm tra sau deploy', [{ text: 'GET /api/v1/health/live', mono: true }, { text: 'GET /api/v1/health/ready', mono: true }]],
  ];
  pipeline.forEach(([title, lines], i) => {
    const x = 40 + i * 306;
    p.push(sbox(x, y, 276, 120, title, lines, 'plan'));
    if (i < pipeline.length - 1) p.push(sarrow([[x + 276, y + 60], [x + 306, y + 60]], 'plan'));
  });
  y += 150;
  const extras = [
    ['VPS', ['chỉ mở cổng 80/443', 'tường lửa, cập nhật bảo mật']],
    ['Secrets', ['GitHub Secrets / biến môi trường máy chủ', 'không commit .env']],
    ['Sao lưu dữ liệu', ['sao lưu PostgreSQL định kỳ ra nơi khác', 'thử khôi phục định kỳ']],
    ['Giám sát', ['gọi /health/live, /health/ready', 'cảnh báo khi lỗi']],
  ];
  extras.forEach(([title, lines], i) => {
    p.push(sbox(40 + i * 385, y, 365, 100, title, lines, 'plan'));
  });
  return svgDoc(1600, y + 140, p.join('\n'), 'Kiến trúc triển khai Asteria Property');
}

// ---------------------------------------------------------------------------------------------
// 11. Trang tổng hợp
// ---------------------------------------------------------------------------------------------

const DIAGRAMS = [
  { id: 'system', file: 'system-architecture.svg', title: 'Kiến trúc hệ thống', source: 'apps/, packages/, apps/api/src/modules (thư mục rỗng = dự kiến)' },
  { id: 'usecase', file: 'use-case.svg', title: 'Use case', source: 'controller thật + module còn trống' },
  { id: 'workflow', file: 'workflow.svg', title: 'Workflow', source: 'dist/*-api.js, controller, quy trình Git' },
  { id: 'auth', file: 'authentication-flow.svg', title: 'Xác thực & phân quyền', source: 'apps/api/src/modules/identity' },
  { id: 'listing', file: 'listing-sequence.svg', title: 'Đăng tin → duyệt → công khai', source: 'real-estate/listings, real-estate/moderation' },
  { id: 'api', file: 'api-endpoints.svg', title: 'API', source: 'sinh hoàn toàn từ *.controller.ts' },
  { id: 'database', file: 'database-erd.svg', title: 'Sơ đồ CSDL', source: 'sinh hoàn toàn từ prisma/schema.prisma' },
  { id: 'deploy', file: 'deployment-architecture.svg', title: 'Triển khai', source: 'infrastructure/, .openai/hosting.json, .github (chưa có)' },
  { id: 'folders', file: 'folder-structure.svg', title: 'Cấu trúc thư mục', source: 'ổ đĩa (mọi đường dẫn được kiểm tra)' },
];

function renderIndex() {
  const legendHtml = Object.values(STATUS)
    .map((s) => `<li><span class="pill" style="background:${s.stroke}">${esc(s.label)}</span>${esc(s.meaning)}</li>`)
    .join('\n      ');
  const nav = DIAGRAMS.map((d) => `<a href="#${d.id}">${esc(d.title)}</a>`).join('');
  const sections = DIAGRAMS.map(
    (d) => `  <section id="${d.id}">
    <h2>${esc(d.title)}</h2>
    <p class="source">Đối chiếu với: ${esc(d.source)} · <a href="${d.file}">mở ảnh riêng</a></p>
    <div class="frame"><img src="${d.file}" alt="${esc(d.title)}" loading="lazy"></div>
  </section>`,
  ).join('\n');
  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Kiến trúc · Asteria Property</title>
  <style>
    body { margin: 0; font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: ${NAVY}; background: #f1f5f9; }
    header { background: ${NAVY}; color: #fff; padding: 28px 40px; }
    header h1 { margin: 0 0 6px; font-size: 26px; }
    header p { margin: 0; color: #cbd5e1; }
    nav { position: sticky; top: 0; background: #fff; border-bottom: 1px solid #e2e8f0; padding: 12px 40px; display: flex; flex-wrap: wrap; gap: 8px 22px; z-index: 1; }
    nav a { color: ${NAVY}; font-weight: 600; text-decoration: none; }
    nav a:hover { color: #a16207; }
    .legend { margin: 20px 40px 0; padding: 14px 18px; background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; }
    .legend ul { margin: 6px 0 0; padding: 0; list-style: none; }
    .legend li { margin: 6px 0; color: #475569; }
    .pill { display: inline-block; min-width: 104px; margin-right: 10px; padding: 2px 10px; border-radius: 999px; color: #fff; font-size: 12px; font-weight: 700; text-align: center; }
    section { padding: 28px 40px 8px; }
    h2 { margin: 0 0 4px; font-size: 20px; }
    .source { margin: 0 0 12px; color: #64748b; font-size: 13px; }
    .source a { color: #1d4ed8; }
    .frame { background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; overflow: auto; }
    .frame img { display: block; max-width: none; }
  </style>
</head>
<body>
  <header>
    <h1>Kiến trúc Asteria Property</h1>
    <p>${DIAGRAMS.length} sơ đồ · sinh bằng <code>node tools/architecture-docs.mjs</code> từ code hiện tại · ${new Date().toISOString().slice(0, 10)}</p>
  </header>
  <nav>${nav}</nav>
  <div class="legend">
    <strong>Trạng thái</strong>
    <ul>
      ${legendHtml}
    </ul>
  </div>
${sections}
</body>
</html>
`;
}

// ---------------------------------------------------------------------------------------------

mkdirSync(OUT, { recursive: true });
const schemaSource = readFileSync(join(ROOT, 'apps/api/prisma/schema.prisma'), 'utf8');
const models = parseSchema(schemaSource);
const migrationSql = walk('apps/api/prisma/migrations')
  .filter((f) => f.endsWith('.sql'))
  .map((f) => readFileSync(join(ROOT, f), 'utf8'))
  .join('\n');
for (const model of models.values()) {
  if (!migrationSql.includes(`CREATE TABLE "${model.table}"`)) throw new Error(`Bảng ${model.table} chưa có migration`);
}
const facts = { ...analyse(), tables: models.size, migrations: subdirs('apps/api/prisma/migrations').length };
const outputs = {
  'system-architecture.svg': renderSystemArchitecture(facts),
  'use-case.svg': renderUseCase(facts),
  'workflow.svg': renderWorkflow(facts),
  'authentication-flow.svg': renderAuthFlow(facts),
  'listing-sequence.svg': renderListingSequence(facts),
  'api-endpoints.svg': renderApi(facts),
  'database-erd.svg': renderErd(models),
  'deployment-architecture.svg': renderDeployment(),
  'folder-structure.svg': renderTree(),
  'index.html': renderIndex(),
};
for (const d of DIAGRAMS) if (!outputs[d.file]) throw new Error(`index.html trỏ tới ${d.file} nhưng không sinh file này`);
for (const [file, content] of Object.entries(outputs)) writeFileSync(join(OUT, file), content);
console.log(
  `docs/architecture: ${DIAGRAMS.length} sơ đồ + index.html · ${models.size} bảng (đều có migration) · ${facts.endpoints.length} endpoint từ controller`,
);
