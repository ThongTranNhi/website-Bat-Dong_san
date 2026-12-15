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
    models: ['EmailVerificationToken', 'PasswordResetToken', 'Role', 'UserRole', 'Permission', 'RolePermission'],
  },
  { title: 'Bất động sản', color: NAVY, models: ['Location', 'Category', 'Property', 'ModerationDecision'] },
  { title: 'Tin đăng & kiểm duyệt', color: NAVY, models: ['Listing', 'ListingRevision'] },
  { title: 'Hiển thị website', color: '#a16207', models: ['Advisor', 'Project'] },
  {
    title: 'Hiển thị website · CRM',
    color: '#a16207',
    models: ['ListingShowcase', 'ListingDistrictPlacement', 'Contact', 'Lead'],
  },
];
const CRM_MODELS = new Set(['Contact', 'Lead']);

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
        { path: 'dist', name: '*-api.js', note: `${filesIn('dist', /-api\.js$/).join(', ')} (gọi backend, giữ dữ liệu tĩnh khi lỗi)` },
        { path: 'dist', name: '*-data.js', note: `${filesIn('dist', /-data\.js$/).join(', ')} (dữ liệu tĩnh dự phòng)` },
        { path: 'dist/assets', name: 'assets/', note: 'Ảnh, mặt bằng, avatar chuyên viên' },
      ] },
      { path: 'docs', name: 'docs/', note: 'Tài liệu', children: [
        { path: 'docs/architecture', name: 'architecture/', note: 'Workflow, cây thư mục, sơ đồ CSDL (SVG + index.html)' },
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
    `<text x="40" y="76" ${FONT} font-size="14" fill="#475569">Tệp Markdown (*.md) chỉ giữ trên máy, không đưa lên GitHub · node_modules, dist build, .env không có trong repo</text>`,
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
// 3. Workflow
// ---------------------------------------------------------------------------------------------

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
const arrow = (x1, y1, x2, y2, { gold = false, dash = false, label = '' } = {}) =>
  `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${gold ? GOLD : '#64748b'}" stroke-width="1.8" fill="none"${dash ? ' stroke-dasharray="6 5"' : ''} marker-end="url(#${gold ? 'arrow-gold' : 'arrow'})"/>` +
  (label
    ? `<text x="${(x1 + x2) / 2}" y="${Math.min(y1, y2) - 8}" ${FONT} font-size="11.5" fill="#64748b" text-anchor="middle">${esc(label)}</text>`
    : '');
const section = (y, title, subtitle) =>
  `<text x="40" y="${y}" ${FONT} font-size="19" font-weight="700" fill="${NAVY}">${esc(title)}</text>` +
  `<text x="40" y="${y + 22}" ${FONT} font-size="13" fill="#64748b">${esc(subtitle)}</text>` +
  `<path d="M40 ${y + 34}H1560" stroke="#e2e8f0"/>`;

function renderWorkflow() {
  const p = [
    `<text x="40" y="48" ${FONT} font-size="26" font-weight="700" fill="${NAVY}">Workflow · Asteria Property</text>`,
    `<text x="40" y="76" ${FONT} font-size="14" fill="#475569">Doanh nghiệp trung gian: Member tạo nguồn cung (đăng tin), doanh nghiệp quản lý nguồn cầu (khách) và phân công Sales. Backend NestJS là nơi kiểm soát quyền, bảo mật và trạng thái.</text>`,
  ];

  // A. Luồng dữ liệu
  let y = 120;
  p.push(section(y, 'A. Luồng dữ liệu của website', 'Trang hiện dữ liệu tĩnh ngay, sau đó thay bằng dữ liệu API nếu API trả về trong 4 giây; lỗi thì giữ dữ liệu tĩnh.'));
  y += 60;
  p.push(
    box(40, y, 220, 110, 'Trình duyệt', ['Khách truy cập', 'website Asteria']),
    box(320, y, 300, 110, 'Website tĩnh (dist/)', ['HTML/CSS/JS + *-data.js', 'hiện dữ liệu tĩnh ngay', '*-api.js gọi API (timeout 4s)']),
    box(680, y, 330, 110, 'API NestJS  /api/v1', ['Guard, Zod, rate limit, CORS', 'Không trả PII của chủ nhà', 'Swagger tắt ở production'], { stroke: GOLD }),
    box(1070, y, 220, 110, 'Prisma ORM', ['Truy vấn có kiểu', 'migrate deploy']),
    box(1350, y, 210, 110, 'Supabase', ['PostgreSQL 16', 'RLS bật, chặn Data API', 'SSL + CA riêng']),
    arrow(260, y + 55, 320, y + 55),
    arrow(620, y + 45, 680, y + 45, { gold: true, label: 'fetch' }),
    arrow(680, y + 75, 620, y + 75, { dash: true, label: 'JSON' }),
    arrow(1010, y + 55, 1070, y + 55),
    arrow(1290, y + 55, 1350, y + 55),
  );
  y += 130;
  const endpoints = [
    ['GET /categories', 'category.html'],
    ['GET /listings', 'category.html (308 tin, lọc theo nhóm/danh mục)'],
    ['GET /projects', 'Trang chủ · Dự án F1 + dự án nổi bật'],
    ['GET /collections/doc-quyen-asteria', 'Trang chủ · Độc quyền Asteria'],
    ['GET /districts/:quận/listings', '4 trang quận (360 tin)'],
    ['POST /leads', 'Form tư vấn / xem nhà / bảng giá'],
    ['/auth, /me/listings, /moderation, /crm', 'Đăng nhập, đăng tin, duyệt tin, CRM (chưa có giao diện)'],
  ];
  p.push(`<text x="320" y="${y + 4}" ${FONT} font-size="13" font-weight="700" fill="${NAVY}">API công khai đang dùng</text>`);
  endpoints.forEach(([route, use], i) => {
    p.push(
      `<text x="320" y="${y + 26 + i * 20}" ${MONO} font-size="12" fill="#1d4ed8">${esc(route)}</text>`,
      `<text x="660" y="${y + 26 + i * 20}" ${FONT} font-size="12" fill="#475569">${esc(use)}</text>`,
    );
  });

  // B. Nghiệp vụ tin đăng
  y += 190;
  p.push(section(y, 'B. Vòng đời tin đăng', 'Mỗi lần sửa tạo revision mới; chỉ revision đã duyệt được hiển thị công khai. Thông tin chủ nhà chỉ Member và nhân viên thấy.'));
  y += 60;
  const states = [
    ['Member tạo tin', 'DRAFT', ['Soạn nội dung,', 'ảnh, giá, địa chỉ']],
    ['Gửi duyệt', 'PENDING_REVIEW', ['revision SUBMITTED']],
    ['Kiểm duyệt', 'Nhân viên', ['checklist + quyết định']],
    ['Công khai', 'PUBLISHED', ['revision APPROVED', 'slug cố định']],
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
  p.push(section(y, 'C. Khách hàng và CRM', 'Khách không thấy liên hệ của chủ nhà; mọi liên hệ đi qua form → lead → Sales được phân công.'));
  y += 60;
  const leads = ['NEW', 'ASSIGNED', 'CONTACTED', 'QUALIFIED', 'VIEWING_SCHEDULED', 'NEGOTIATING', 'WON / LOST'];
  p.push(box(40, y, 220, 90, 'Khách gửi form', ['Tư vấn · Xem nhà', 'Bảng giá (POST /leads)']));
  leads.forEach((status, i) => {
    const x = 310 + i * 180;
    p.push(
      `<rect x="${x}" y="${y + 25}" width="150" height="40" rx="20" fill="${i === leads.length - 1 ? '#fef3c7' : '#f1f5f9'}" stroke="${i === leads.length - 1 ? GOLD : '#94a3b8'}"/>`,
      `<text x="${x + 75}" y="${y + 50}" ${MONO} font-size="11.5" font-weight="700" fill="${NAVY}" text-anchor="middle">${esc(status)}</text>`,
    );
    p.push(arrow(i === 0 ? 260 : x - 30, y + 45, x, y + 45));
  });

  // D. Phát triển & triển khai
  y += 150;
  p.push(section(y, 'D. Quy trình phát triển và triển khai', 'Mỗi bước commit, push, PR, merge, migrate production và deploy đều cần người phụ trách duyệt.'));
  y += 60;
  const steps = [
    ['Nhánh riêng', ['feature/… · fix/…', 'chore/…']],
    ['Kiểm tra local', ['typecheck · lint', 'vitest']],
    ['Commit', ['Conventional', 'Commits']],
    ['Push + PR', ['vào main', '(CI: chưa thiết lập)']],
    ['Migrate', ['prisma migrate', 'deploy']],
    ['Nạp dữ liệu', ['seed:website-*', '(chạy thử trước)']],
    ['Deploy', ['API + Nginx', '(Docker)']],
  ];
  steps.forEach(([title, lines], i) => {
    const x = 40 + i * 222;
    p.push(box(x, y, 180, 90, title, lines, { stroke: i === 4 || i === 5 ? GOLD : NAVY }));
    if (i < steps.length - 1) p.push(arrow(x + 180, y + 45, x + 222, y + 45));
  });
  const height = y + 130;
  return svgDoc(1600, height, p.join('\n'), 'Workflow Asteria Property');
}

// ---------------------------------------------------------------------------------------------

function renderIndex() {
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
    nav { position: sticky; top: 0; background: #fff; border-bottom: 1px solid #e2e8f0; padding: 12px 40px; display: flex; gap: 24px; z-index: 1; }
    nav a { color: ${NAVY}; font-weight: 600; text-decoration: none; }
    nav a:hover { color: #a16207; }
    section { padding: 28px 40px; }
    h2 { margin: 0 0 14px; font-size: 20px; }
    .frame { background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; overflow: auto; }
    .frame img { display: block; max-width: none; }
  </style>
</head>
<body>
  <header>
    <h1>Kiến trúc Asteria Property</h1>
    <p>Sinh bằng <code>node tools/architecture-docs.mjs</code> · ${new Date().toISOString().slice(0, 10)}</p>
  </header>
  <nav><a href="#workflow">Workflow</a><a href="#folders">Cấu trúc thư mục</a><a href="#database">Sơ đồ CSDL</a></nav>
  <section id="workflow"><h2>Workflow</h2><div class="frame"><img src="workflow.svg" alt="Workflow"></div></section>
  <section id="folders"><h2>Cấu trúc thư mục</h2><div class="frame"><img src="folder-structure.svg" alt="Cấu trúc thư mục"></div></section>
  <section id="database"><h2>Sơ đồ cơ sở dữ liệu</h2><div class="frame"><img src="database-erd.svg" alt="Sơ đồ cơ sở dữ liệu"></div></section>
</body>
</html>
`;
}

mkdirSync(OUT, { recursive: true });
const models = parseSchema(readFileSync(join(ROOT, 'apps/api/prisma/schema.prisma'), 'utf8'));
writeFileSync(join(OUT, 'database-erd.svg'), renderErd(models));
writeFileSync(join(OUT, 'folder-structure.svg'), renderTree());
writeFileSync(join(OUT, 'workflow.svg'), renderWorkflow());
writeFileSync(join(OUT, 'index.html'), renderIndex());
console.log(`docs/architecture: ${models.size} bảng, 3 sơ đồ SVG + index.html`);
