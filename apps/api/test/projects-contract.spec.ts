import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import {
  loadWebsiteCatalog,
  websiteAdvisors,
  websiteItems,
} from '../src/modules/real-estate/catalog-import/website-catalog.js';
import {
  ADVISOR_BY_AVATAR,
  assertCanonicalAdvisors,
  FEATURED_PROJECT_IDS,
  loadWebsiteProperties,
  parseProjectCards,
  type SeedProject,
  type WebsiteProperty,
  websiteProjects,
} from '../src/modules/real-estate/catalog-import/website-projects.js';
import { parseBadges } from '../src/modules/real-estate/projects/prisma-projects.query.js';
import { toProjectView } from '../src/modules/real-estate/projects/project-views.js';
import type { ProjectRecord } from '../src/modules/real-estate/projects/projects.query.js';

/**
 * Hợp đồng trang chủ ↔ backend cho dự án: dự án trên trang chủ (PROPERTIES_DB trong dist/app.js và
 * thẻ "Dự án F1" trong dist/index.html), sau khi nạp vào database và đọc qua GET /projects, phải được
 * dist/projects-api.js dựng lại y hệt. Ngoại lệ duy nhất đã được chủ dự án quyết định: chuyên viên
 * thống nhất 4 người (tên, số điện thoại lấy từ trang danh mục; ảnh đại diện giữ như website).
 */
const DIST = resolve(import.meta.dirname, '..', '..', '..', 'dist');
const read = (file: string) => readFileSync(resolve(DIST, file), 'utf8');

const properties = loadWebsiteProperties(read('app.js'));
const cards = parseProjectCards(read('index.html'));
const projects = websiteProjects(properties, cards);
const advisors = websiteAdvisors(
  websiteItems(loadWebsiteCatalog(read('catalog-data.js'))),
);
const advisorByCode = new Map(
  advisors.map((advisor) => [advisor.code, advisor]),
);

interface ProjectsApi {
  toProperty(project: unknown): Record<string, unknown>;
  toCard(project: unknown): Record<string, unknown> | null;
}

function loadApi(): ProjectsApi {
  const window: { AsteriaProjectsApi?: ProjectsApi } = {};
  runInNewContext(read('projects-api.js'), {
    window,
    setTimeout,
    clearTimeout,
  });
  return window.AsteriaProjectsApi!;
}

const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** Bản ghi PrismaProjectsQuery trả về cho một dự án đã nạp (kèm chuyên viên thống nhất). */
function asStored(seed: SeedProject): ProjectRecord {
  const advisor = advisorByCode.get(seed.advisorCode)!;
  const avatar = Object.entries(ADVISOR_BY_AVATAR).find(
    ([, code]) => code === seed.advisorCode,
  )![0];
  const { advisorCode: _code, priceFromAmount, cardBadges, ...rest } = seed;
  return {
    ...rest,
    priceFromAmount: Number(priceFromAmount),
    cardBadges: parseBadges(plain(cardBadges)),
    advisor: {
      name: advisor.name,
      phone: advisor.phone,
      title: advisor.title,
      avatarUrl: avatar,
    },
  };
}

const apiJson = (seed: SeedProject) => plain(toProjectView(asStored(seed)));

/** Mục PROPERTIES_DB như website sẽ hiển thị sau khi thống nhất chuyên viên. */
function expectedProperty(
  slug: string,
  property: WebsiteProperty,
): Record<string, unknown> {
  const code = ADVISOR_BY_AVATAR[property.advisor.avatar]!;
  const advisor = advisorByCode.get(code)!;
  return {
    ...plain(property),
    // Trường id bên trong không được website dùng; API trả mã dự án (khóa trong PROPERTIES_DB).
    id: slug,
    advisor: {
      name: advisor.name,
      phone: advisor.phone,
      avatar: property.advisor.avatar,
    },
  };
}

describe('Hợp đồng dự án trang chủ ↔ API (dist/projects-api.js)', () => {
  it('trang chủ có 20 thẻ "Dự án F1" (p-1 … p-20) và 3 dự án nổi bật', () => {
    expect(cards.map((card) => card.id)).toEqual(
      Array.from({ length: 20 }, (_, i) => `p-${i + 1}`),
    );
    expect(projects).toHaveLength(23);
    expect(projects.slice(20).map((p) => p.slug)).toEqual([
      ...FEATURED_PROJECT_IDS,
    ]);
    expect(projects.map((p) => p.homepageOrder)).toEqual([
      ...Array.from({ length: 20 }, (_, i) => (i + 1) * 10),
      null,
      null,
      null,
    ]);
  });

  it('cửa sổ chi tiết: mỗi dự án đi qua database và API được dựng lại y hệt (trừ chuyên viên đã thống nhất)', () => {
    const api = loadApi();
    const mismatches = projects.flatMap((seed) => {
      const rebuilt = plain(api.toProperty(apiJson(seed)));
      return JSON.stringify(rebuilt) ===
        JSON.stringify(expectedProperty(seed.slug, properties[seed.slug]!))
        ? []
        : [seed.slug];
    });
    expect(mismatches).toEqual([]);
    const first = projects[0]!;
    expect(plain(api.toProperty(apiJson(first)))).toEqual(
      expectedProperty(first.slug, properties[first.slug]!),
    );
  });

  it('thẻ "Dự án F1": dựng lại y hệt thẻ đang có trên trang chủ', () => {
    const api = loadApi();
    for (const card of cards) {
      const seed = projects.find((p) => p.slug === card.id)!;
      expect(plain(api.toCard(apiJson(seed)))).toEqual(plain(card));
    }
    for (const seed of projects.slice(20))
      expect(api.toCard(apiJson(seed))).toBeNull();
  });

  it('chuyên viên thống nhất: 4 người của trang danh mục, ảnh đại diện như website', () => {
    assertCanonicalAdvisors(advisors);
    const used = new Set(projects.map((p) => p.advisorCode));
    for (const code of used)
      expect(Object.values(ADVISOR_BY_AVATAR)).toContain(code);
    expect(advisorByCode.get('le-hoang-long')).toMatchObject({
      phone: '0908 928 888',
    });
  });

  it('dữ liệu nạp vừa ràng buộc cột của database', () => {
    for (const p of projects) {
      expect(p.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(p.slug.length).toBeLessThanOrEqual(80);
      const limits: [string, number][] = [
        [p.title, 150],
        [p.developerName, 100],
        [p.address, 150],
        [p.exactAddress, 255],
        [p.mapQuery, 255],
        [p.priceText, 40],
        [p.pricePerSqmText, 40],
        [p.salesStatus, 80],
        [p.promo, 80],
        [p.policy, 200],
        [p.areaText, 80],
        [p.roomsText, 80],
        [p.viewText, 120],
        [p.doorText, 120],
        [p.legalText, 150],
        [p.furnishText, 150],
        [p.floorText, 150],
        [p.feeText, 150],
        [p.floorplanUrl, 500],
      ];
      for (const [value, max] of limits) {
        expect(value.trim().length).toBeGreaterThan(0);
        expect(value.length).toBeLessThanOrEqual(max);
      }
      expect(p.descriptionParagraphs.length).toBeLessThanOrEqual(20);
      for (const paragraph of p.descriptionParagraphs)
        expect(paragraph.length).toBeLessThanOrEqual(1000);
      expect(p.amenities.length).toBeLessThanOrEqual(30);
      for (const amenity of p.amenities)
        expect(amenity.length).toBeLessThanOrEqual(100);
      expect(p.photoUrls.length).toBeLessThanOrEqual(30);
      for (const url of p.photoUrls)
        expect(url.length).toBeLessThanOrEqual(500);
      expect(p.cardSpecs.length).toBeLessThanOrEqual(6);
      for (const spec of p.cardSpecs)
        expect(spec.length).toBeLessThanOrEqual(80);
      expect(p.cardBadges.length).toBeLessThanOrEqual(4);
      expect(p.priceFromAmount > 0n).toBe(true);
    }
  });

  it('nhãn JSON lạ trong database không lọt ra API', () => {
    expect(
      parseBadges([
        { kind: 'f1', label: 'A' },
        { kind: 'x', label: 'B' },
        'c',
        null,
        { kind: 'promo' },
      ]),
    ).toEqual([{ kind: 'f1', label: 'A' }]);
    expect(parseBadges({ kind: 'f1' })).toEqual([]);
  });
});
