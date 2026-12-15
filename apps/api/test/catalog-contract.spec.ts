import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';

/**
 * Hợp đồng website ↔ backend: danh mục trong migration phải giống hệt danh mục website đang hiển thị
 * (dist/catalog-data.js). Website là nguồn chuẩn; không được tự ý đổi slug, tên, nhóm, mô tả hay thứ tự.
 */
const REPO_ROOT = resolve(import.meta.dirname, '..', '..', '..');
const MIGRATIONS_DIR = resolve(import.meta.dirname, '..', 'prisma', 'migrations');

interface WebCategory {
  slug: string;
  group: 'ban' | 'thue' | 'du-an';
  title: string;
  desc: string;
  isRent: boolean;
}

function loadWebCategories(): WebCategory[] {
  const sandbox: { window: { ASTERIA_CATALOG?: { configs: WebCategory[] } } } = { window: {} };
  runInNewContext(readFileSync(resolve(REPO_ROOT, 'dist', 'catalog-data.js'), 'utf8'), sandbox);
  const configs = sandbox.window.ASTERIA_CATALOG?.configs;
  if (!configs) throw new Error('dist/catalog-data.js không tạo window.ASTERIA_CATALOG');
  return configs;
}

interface SeededCategory {
  slug: string;
  name: string;
  transactionType: string;
  group: string;
  description: string;
  sortOrder: number;
}

/** Đọc các dòng VALUES của câu INSERT danh mục trong migration catalog_categories. */
function loadSeededCategories(): SeededCategory[] {
  const dir = readdirSync(MIGRATIONS_DIR).find((name) => name.endsWith('_catalog_categories'));
  if (!dir) throw new Error('không tìm thấy migration catalog_categories');
  const sql = readFileSync(resolve(MIGRATIONS_DIR, dir, 'migration.sql'), 'utf8');
  const text = `'((?:[^']|'')*)'`;
  const row = new RegExp(
    `^\\s*\\(${text}, ${text}, ARRAY\\[${text}\\]::"transaction_type"\\[\\], ${text}::"category_group", ${text}, (\\d+), true, now\\(\\), now\\(\\)\\)`,
    'gm',
  );
  const unquote = (value: string | undefined) => (value ?? '').replace(/''/g, "'");
  return [...sql.matchAll(row)].map((match) => ({
    slug: unquote(match[1]),
    name: unquote(match[2]),
    transactionType: unquote(match[3]),
    group: unquote(match[4]),
    description: unquote(match[5]),
    sortOrder: Number(match[6]),
  }));
}

const GROUP_BY_WEB = { ban: 'SALE', thue: 'RENT', 'du-an': 'PROJECT' } as const;

describe('Catalog contract: website ↔ migration', () => {
  const web = loadWebCategories();
  const seeded = loadSeededCategories();

  it('website có 22 danh mục: 12 bán, 6 cho thuê, 4 dự án', () => {
    expect(web).toHaveLength(22);
    expect(web.filter((c) => c.group === 'ban')).toHaveLength(12);
    expect(web.filter((c) => c.group === 'thue')).toHaveLength(6);
    expect(web.filter((c) => c.group === 'du-an')).toHaveLength(4);
  });

  it('migration seed đúng từng danh mục của website, cùng thứ tự', () => {
    expect(seeded).toEqual(
      web.map((category, index) => ({
        slug: category.slug,
        name: category.title,
        transactionType: category.isRent ? 'RENT' : 'SALE',
        group: GROUP_BY_WEB[category.group],
        description: category.desc,
        sortOrder: (index + 1) * 10,
      })),
    );
  });
});
