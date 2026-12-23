import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import {
  CATEGORY_GROUP_WEB,
  type CategoryGroup,
} from '../src/modules/real-estate/categories/categories.repository.js';
import {
  COMPANY_OWNER,
  loadWebsiteCatalog,
  locationForDistrict,
  type SeedListing,
  toSeedListing,
  WEBSITE_PROVINCE,
  type WebsiteCatalog,
  type WebsiteCatalogItem,
  websiteAdvisors,
  websiteItems,
} from '../src/modules/real-estate/catalog-import/website-catalog.js';
import { toPublicSummary } from '../src/modules/real-estate/listings/listing-views.js';
import type { PublicListingRecord } from '../src/modules/real-estate/listings/public-listings.query.js';

/**
 * Hợp đồng website ↔ backend cho tin: tin đang hiển thị trên website (dist/catalog-data.js), sau khi
 * nạp vào database (catalog-import) và đọc qua API công khai, phải được dist/catalog-api.js dựng lại
 * y hệt item gốc. Website là nguồn chuẩn: không được đổi nội dung hay thứ tự tin.
 */
const DIST = resolve(import.meta.dirname, '..', '..', '..', 'dist');
const PUBLISHED_FROM = new Date('2026-11-30T00:00:00.000Z');

const catalogSource = readFileSync(resolve(DIST, 'catalog-data.js'), 'utf8');
const loaderSource = readFileSync(resolve(DIST, 'catalog-api.js'), 'utf8');
const catalog = loadWebsiteCatalog(catalogSource);
const items = websiteItems(catalog);

const GROUP_BY_WEB: Record<string, CategoryGroup> = {
  ban: 'SALE',
  thue: 'RENT',
  'du-an': 'PROJECT',
};

/** Đi qua đúng kiểu cột của database: Decimal(12,2), Decimal(9,6), BigInt. */
function decimal(value: number, scale: number): number {
  return Number(value.toFixed(scale));
}

/** Bản ghi mà PrismaPublicListingsQuery trả về cho một tin đã nạp. */
function asStored(
  item: WebsiteCatalogItem,
  seed: SeedListing,
): PublicListingRecord {
  const district = locationForDistrict(item.district);
  const locations =
    district.parentCode === null ? [district] : [WEBSITE_PROVINCE, district];
  const advisor = websiteAdvisors([item])[0]!;
  return {
    slug: seed.slug,
    transactionType: seed.transactionType,
    publishedAt: seed.publishedAt,
    title: seed.revision.title,
    description: seed.revision.description,
    priceAmount: Number(seed.revision.priceAmount),
    priceUnit: seed.revision.priceUnit,
    isNegotiable: false,
    publicAddress: seed.revision.publicAddress,
    area: decimal(seed.revision.area, 2),
    bedrooms: null,
    bathrooms: null,
    floors: null,
    frontage: null,
    direction: null,
    legalStatus: seed.revision.legalStatus,
    category: {
      slug: item.categorySlug,
      name: item.categoryTitle,
      group: GROUP_BY_WEB[item.group]!,
    },
    code: seed.code,
    badge: seed.badge,
    isVerified: seed.isVerified,
    projectName: seed.revision.projectName,
    highlights: seed.revision.highlights,
    legalNote: seed.revision.legalNote,
    photoUrls: seed.revision.photoUrls,
    map: {
      lat: decimal(seed.revision.mapLatitude, 6),
      lng: decimal(seed.revision.mapLongitude, 6),
    },
    advisor: {
      name: advisor.name,
      phone: advisor.phone,
      title: advisor.title,
      avatarUrl: null,
    },
    locations: locations.map(({ level, slug, name }) => ({
      level,
      slug,
      name,
    })),
  };
}

interface LoaderWindow {
  ASTERIA_CATALOG?: WebsiteCatalog & { source?: string };
  ASTERIA_CATALOG_READY?: Promise<void>;
  ASTERIA_API_BASE?: string;
  AsteriaCatalogApi?: {
    toCatalogItem(listing: unknown, config: unknown): WebsiteCatalogItem;
  };
  location?: { search: string; hostname: string };
}

/** Chạy catalog-data.js rồi catalog-api.js như trình duyệt, với fetch giả. */
function runLoader(
  search: string,
  fetchImpl?: (url: string) => Promise<unknown>,
) {
  const window: LoaderWindow = fetchImpl
    ? {
        location: { search, hostname: 'example.test' },
        ASTERIA_API_BASE: 'https://api.test/v1',
      }
    : {};
  const context = {
    window,
    fetch: fetchImpl,
    URLSearchParams,
    AbortController,
    setTimeout,
    clearTimeout,
    Promise,
  };
  runInNewContext(catalogSource, context);
  runInNewContext(loaderSource, context);
  return window;
}

function apiJson(item: WebsiteCatalogItem, index: number): unknown {
  const seed = toSeedListing(item, index, PUBLISHED_FROM);
  return JSON.parse(JSON.stringify(toPublicSummary(asStored(item, seed))));
}

const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

describe('Hợp đồng tin website ↔ API (dist/catalog-api.js)', () => {
  it('website có đủ 308 tin, slug duy nhất', () => {
    expect(items).toHaveLength(308);
    expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
  });

  it('mỗi tin đi qua database và API được dựng lại y hệt item website', () => {
    const { AsteriaCatalogApi } = runLoader('');
    const mismatches = items.flatMap((item, index) => {
      const rebuilt = plain(
        AsteriaCatalogApi!.toCatalogItem(
          apiJson(item, index),
          catalog.bySlug[item.categorySlug],
        ),
      );
      return JSON.stringify(rebuilt) === JSON.stringify(plain(item))
        ? []
        : [item.id];
    });
    expect(mismatches).toEqual([]);
    // So sánh chi tiết một tin để lỗi dễ đọc.
    const first = items[0]!;
    expect(
      plain(
        AsteriaCatalogApi!.toCatalogItem(
          apiJson(first, 0),
          catalog.bySlug[first.categorySlug],
        ),
      ),
    ).toEqual(plain(first));
  });

  it('dữ liệu nạp vừa ràng buộc cột của database', () => {
    const seeds = items.map((item, index) =>
      toSeedListing(item, index, PUBLISHED_FROM),
    );
    for (const seed of seeds) {
      expect(seed.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(seed.slug.length).toBeLessThanOrEqual(160);
      expect(seed.code.length).toBeLessThanOrEqual(30);
      expect(seed.badge.length).toBeLessThanOrEqual(40);
      expect(seed.revision.title.length).toBeLessThanOrEqual(150);
      expect(seed.revision.publicAddress.length).toBeLessThanOrEqual(255);
      expect(seed.revision.projectName.length).toBeLessThanOrEqual(150);
      expect(seed.revision.highlights.length).toBeLessThanOrEqual(150);
      expect(seed.revision.legalNote.length).toBeLessThanOrEqual(255);
      expect(seed.revision.photoUrls.length).toBeGreaterThan(0);
      expect(seed.revision.photoUrls.length).toBeLessThanOrEqual(30);
      for (const url of seed.revision.photoUrls)
        expect(url.length).toBeLessThanOrEqual(500);
      expect(decimal(seed.revision.area, 2)).toBe(seed.revision.area);
      expect(decimal(seed.revision.mapLatitude, 6)).toBe(
        seed.revision.mapLatitude,
      );
      expect(decimal(seed.revision.mapLongitude, 6)).toBe(
        seed.revision.mapLongitude,
      );
      expect(seed.revision.priceAmount > 0n).toBe(true);
    }
    // Thứ tự "mới nhất" của API trùng thứ tự website.
    const times = seeds.map((seed) => seed.publishedAt.getTime());
    expect([...times].sort((a, b) => b - a)).toEqual(times);

    for (const advisor of websiteAdvisors(items)) {
      expect(advisor.code).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(advisor.phone).toMatch(/^[0-9 .+]{8,20}$/);
    }
    expect(websiteAdvisors(items)).toHaveLength(4);
    for (const district of new Set(items.map((item) => item.district))) {
      const location = locationForDistrict(district);
      expect(location.code).toMatch(/^[A-Za-z0-9_-]{1,20}$/);
      expect(location.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });

  it('chủ nhà của tin nhập là doanh nghiệp và không lộ ra API công khai', () => {
    const json = JSON.stringify(apiJson(items[0]!, 0));
    expect(json).not.toContain(COMPANY_OWNER.phone);
    for (const key of [
      'ownerName',
      'ownerPhone',
      'fullAddress',
      'latitude',
      'longitude',
    ]) {
      expect(json).not.toContain(`"${key}"`);
    }
  });

  it('nhóm danh mục của API khớp nhóm website', () => {
    for (const item of items) {
      const web = CATEGORY_GROUP_WEB[GROUP_BY_WEB[item.group]!];
      expect([web.slug, web.label]).toEqual([item.group, item.groupLabel]);
    }
  });

  describe('trang danh mục', () => {
    const slug = 'ban-can-ho-chung-cu';
    const categoryItems = catalog.bySlug[slug]!.items;

    it('dùng tin từ API khi API trả dữ liệu, gọi đúng danh mục', async () => {
      const urls: string[] = [];
      const window = runLoader(`?cat=${slug}`, async (url) => {
        urls.push(url);
        // API đảo thứ tự và thêm một danh mục website không có: phải theo thứ tự API và bỏ danh mục lạ.
        const listings = categoryItems
          .map((item) => apiJson(item, items.indexOf(item)))
          .reverse();
        const stray = {
          ...(listings[0] as object),
          category: {
            slug: 'khong-co',
            name: 'X',
            group: 'ban',
            groupLabel: 'X',
          },
        };
        return {
          ok: true,
          json: async () => ({
            items: [...listings, stray],
            page: 1,
            pageSize: 50,
            totalItems: 15,
            totalPages: 1,
          }),
        };
      });
      await window.ASTERIA_CATALOG_READY;
      expect(urls).toEqual([
        `https://api.test/v1/listings?category=${slug}&sort=newest&pageSize=50&page=1`,
      ]);
      expect(window.ASTERIA_CATALOG!.source).toBe('api');
      expect(plain(window.ASTERIA_CATALOG!.bySlug[slug]!.items)).toEqual(
        plain([...categoryItems].reverse()),
      );
      expect(window.ASTERIA_CATALOG!.bySlug['khong-co']).toBeUndefined();
    });

    it('trang nhóm lấy đủ mọi trang của API', async () => {
      const groupItems = items.filter((item) => item.group === 'thue');
      const pages = [groupItems.slice(0, 50), groupItems.slice(50)];
      const window = runLoader('?group=thue', async (url) => {
        const page = Number(new URL(url).searchParams.get('page'));
        return {
          ok: true,
          json: async () => ({
            items: pages[page - 1]!.map((item) =>
              apiJson(item, items.indexOf(item)),
            ),
            page,
            pageSize: 50,
            totalItems: groupItems.length,
            totalPages: pages.length,
          }),
        };
      });
      await window.ASTERIA_CATALOG_READY;
      const rebuilt = window
        .ASTERIA_CATALOG!.configs.filter((config) => config.group === 'thue')
        .flatMap(
          (config) => window.ASTERIA_CATALOG!.bySlug[config.slug]!.items,
        );
      expect(plain(rebuilt)).toEqual(plain(groupItems));
    });

    it.each([
      ['API lỗi', async () => ({ ok: false, json: async () => ({}) })],
      ['mạng lỗi', async () => Promise.reject(new Error('offline'))],
    ])('%s: giữ dữ liệu tĩnh', async (_name, fetchImpl) => {
      const window = runLoader(`?cat=${slug}`, fetchImpl);
      await window.ASTERIA_CATALOG_READY;
      expect(plain(window.ASTERIA_CATALOG!.bySlug[slug]!.items)).toEqual(
        plain(categoryItems),
      );
    });

    // Phase 1.1: API trả lời thành công là nguồn đúng. Tin tĩnh có thể đã bị ẩn / hết hạn / đã bán trên
    // database, nên 0 tin từ API phải hiện 0 tin, không quay về dữ liệu tĩnh.
    it('API trả 0 tin: hiện 0 tin, không quay về dữ liệu tĩnh', async () => {
      const window = runLoader(`?cat=${slug}`, async () => ({
        ok: true,
        json: async () => ({ items: [], page: 1, pageSize: 50, totalItems: 0, totalPages: 0 }),
      }));
      await window.ASTERIA_CATALOG_READY;
      expect(plain(window.ASTERIA_CATALOG!.bySlug[slug]!.items)).toEqual([]);
      expect(window.ASTERIA_CATALOG!.source).toBe('api');
    });
  });
});
