import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import {
  loadWebsiteCatalog,
  locationForDistrict,
  WEBSITE_PROVINCE,
  websiteAdvisors,
  websiteItems,
} from '../src/modules/real-estate/catalog-import/website-catalog.js';
import {
  ADVISOR_BY_AVATAR,
  loadWebsiteProperties,
  type WebsiteProperty,
} from '../src/modules/real-estate/catalog-import/website-projects.js';
import {
  parseShowcaseCards,
  type SeedShowcase,
  SHOWCASE_COLLECTION,
  websiteShowcase,
} from '../src/modules/real-estate/catalog-import/website-showcase.js';
import { buildWhere } from '../src/modules/real-estate/listings/prisma-public-listings.query.js';
import { parseShowcaseBadges } from '../src/modules/real-estate/showcases/prisma-showcases.query.js';
import { toShowcaseView } from '../src/modules/real-estate/showcases/showcase-views.js';
import type { ShowcaseRecord } from '../src/modules/real-estate/showcases/showcases.query.js';

/**
 * Hợp đồng trang chủ ↔ backend cho băng chuyền "Độc quyền": thẻ .verified-card (dist/index.html) và
 * mục PROPERTIES_DB tương ứng (dist/app.js), sau khi nạp thành tin đã duyệt + showcase và đọc qua
 * GET /collections/doc-quyen-asteria, phải được dist/projects-api.js dựng lại y hệt. Ngoại lệ đã được
 * chủ dự án quyết định: 4 chuyên viên thống nhất (tên, số điện thoại của trang danh mục).
 */
const DIST = resolve(import.meta.dirname, '..', '..', '..', 'dist');
const read = (file: string) => readFileSync(resolve(DIST, file), 'utf8');

const properties = loadWebsiteProperties(read('app.js'));
const cards = parseShowcaseCards(read('index.html'));
const showcase = websiteShowcase(properties, cards);
const advisorByCode = new Map(
  websiteAdvisors(
    websiteItems(loadWebsiteCatalog(read('catalog-data.js'))),
  ).map((advisor) => [advisor.code, advisor]),
);

interface ShowcaseApi {
  toShowcaseProperty(item: unknown): Record<string, unknown>;
  toShowcaseCard(item: unknown): Record<string, unknown>;
}

function loadApi(): ShowcaseApi {
  const window: { AsteriaProjectsApi?: ShowcaseApi } = {};
  runInNewContext(read('projects-api.js'), {
    window,
    setTimeout,
    clearTimeout,
  });
  return window.AsteriaProjectsApi!;
}

const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** Bản ghi PrismaShowcasesQuery trả về cho một tin đã nạp (kèm chuyên viên thống nhất). */
function asStored(seed: SeedShowcase): ShowcaseRecord {
  const advisor = advisorByCode.get(seed.advisorCode)!;
  const avatar = Object.entries(ADVISOR_BY_AVATAR).find(
    ([, code]) => code === seed.advisorCode,
  )![0];
  const { revision } = seed;
  const { collection: _c, cardBadges, ...presentation } = seed.showcase;
  return {
    slug: seed.slug,
    transactionType: seed.transactionType,
    title: revision.title,
    address: revision.publicAddress,
    description: revision.description,
    priceAmount: Number(revision.priceAmount),
    priceUnit: revision.priceUnit,
    legalNote: revision.legalNote,
    photoUrls: revision.photoUrls,
    advisor: {
      name: advisor.name,
      phone: advisor.phone,
      title: advisor.title,
      avatarUrl: avatar,
    },
    ...presentation,
    cardBadges: parseShowcaseBadges(plain(cardBadges)),
  };
}

const apiJson = (seed: SeedShowcase) => plain(toShowcaseView(asStored(seed)));

/**
 * Mục PROPERTIES_DB như website sẽ hiển thị sau khi thống nhất chuyên viên: chuyên viên là người
 * ghi trên thẻ của tin (tên, số điện thoại của trang danh mục; ảnh như thẻ).
 */
function expectedProperty(property: WebsiteProperty): Record<string, unknown> {
  const card = cards.find((c) => c.id === property.id)!;
  const advisor = advisorByCode.get(ADVISOR_BY_AVATAR[card.agentAvatar]!)!;
  return {
    ...plain(property),
    advisor: {
      name: advisor.name,
      phone: advisor.phone,
      avatar: card.agentAvatar,
    },
  };
}

describe('Hợp đồng tin "Độc quyền" trang chủ ↔ API (dist/projects-api.js)', () => {
  it('trang chủ có 20 thẻ "Độc quyền" (p-21 … p-40), theo đúng thứ tự băng chuyền', () => {
    expect(showcase.map((item) => item.slug)).toEqual(
      Array.from({ length: 20 }, (_, i) => `p-${i + 21}`),
    );
    expect(showcase.map((item) => item.showcase.sortOrder)).toEqual(
      Array.from({ length: 20 }, (_, i) => (i + 1) * 10),
    );
    expect(
      showcase.every(
        (item) => item.showcase.collection === SHOWCASE_COLLECTION,
      ),
    ).toBe(true);
    // Một tin cho thuê (giá theo tháng), còn lại là tin bán.
    expect(
      showcase
        .filter((item) => item.transactionType === 'RENT')
        .map((i) => i.slug),
    ).toEqual(['p-25']);
    expect(showcase.find((i) => i.slug === 'p-25')!.revision).toMatchObject({
      priceAmount: 38_000_000n,
      priceUnit: 'PER_MONTH',
    });
  });

  it('cửa sổ chi tiết: mỗi tin đi qua database và API được dựng lại y hệt (trừ chuyên viên đã thống nhất)', () => {
    const api = loadApi();
    const mismatches = showcase.flatMap((seed) =>
      JSON.stringify(plain(api.toShowcaseProperty(apiJson(seed)))) ===
      JSON.stringify(expectedProperty(properties[seed.slug]!))
        ? []
        : [seed.slug],
    );
    expect(mismatches).toEqual([]);
    const first = showcase[0]!;
    expect(plain(api.toShowcaseProperty(apiJson(first)))).toEqual(
      expectedProperty(properties[first.slug]!),
    );
  });

  it('thẻ "Độc quyền": dựng lại y hệt thẻ đang có, chuyên viên là người thống nhất cùng ảnh', () => {
    const api = loadApi();
    for (const card of cards) {
      const seed = showcase.find((item) => item.slug === card.id)!;
      const rebuilt = plain(api.toShowcaseCard(apiJson(seed)));
      const advisor = advisorByCode.get(seed.advisorCode)!;
      const { agentAvatar, agentName, ...shown } = card;
      const { agent, ...rest } = rebuilt as { agent: unknown };
      expect(rest).toEqual(plain(shown));
      expect(agent).toEqual({
        name: advisor.name,
        phone: advisor.phone,
        avatar: agentAvatar,
      });
      // Tên trên thẻ đã là tên thống nhất; chỉ số điện thoại đổi.
      expect(agentName).toBe(advisor.name);
    }
  });

  it('khu vực nội bộ: theo địa chỉ công khai, ngoài khu vực nổi bật thì gắn cấp TP. Hồ Chí Minh', () => {
    const byCode = Object.fromEntries(
      showcase.map((item) => [item.slug, item.locationCode]),
    );
    expect(byCode['p-21']).toBe(locationForDistrict('Thảo Điền').code);
    expect(byCode['p-22']).toBe(locationForDistrict('Quận 1').code);
    expect(byCode['p-23']).toBe(locationForDistrict('Phú Mỹ Hưng').code);
    expect(byCode['p-24']).toBe(locationForDistrict('Thủ Thiêm').code);
    expect(byCode['p-35']).toBe(locationForDistrict('Bình Thạnh').code);
    expect(byCode['p-28']).toBe(WEBSITE_PROVINCE.code);
  });

  it('dữ liệu nạp vừa ràng buộc cột của database', () => {
    for (const item of showcase) {
      const { revision: r, showcase: s } = item;
      expect(item.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      const limits: [string, number][] = [
        [r.title, 150],
        [r.publicAddress, 255],
        [r.fullAddress, 500],
        [r.legalNote, 255],
        [s.developerName, 100],
        [s.priceText, 40],
        [s.pricePerSqmText, 40],
        [s.salesStatus, 80],
        [s.promo, 80],
        [s.policy, 200],
        [s.areaText, 80],
        [s.roomsText, 80],
        [s.viewText, 120],
        [s.doorText, 120],
        [s.furnishText, 150],
        [s.floorText, 150],
        [s.feeText, 150],
        [s.floorplanUrl, 500],
        [s.cardImageUrl, 500],
      ];
      for (const [value, max] of limits) {
        expect(value.trim().length).toBeGreaterThan(0);
        expect(value.length).toBeLessThanOrEqual(max);
      }
      expect(r.area).toBeGreaterThan(0);
      expect(r.priceAmount > 0n).toBe(true);
      expect(r.photoUrls.length).toBeLessThanOrEqual(30);
      for (const url of r.photoUrls)
        expect(url.length).toBeLessThanOrEqual(500);
      expect(s.amenities.length).toBeLessThanOrEqual(30);
      for (const amenity of s.amenities)
        expect(amenity.length).toBeLessThanOrEqual(100);
      expect(s.cardSpecs.length).toBeLessThanOrEqual(6);
      for (const spec of s.cardSpecs)
        expect(spec.length).toBeLessThanOrEqual(80);
      expect(s.cardBadges.length).toBeLessThanOrEqual(4);
    }
  });

  it('danh sách tin công khai loại tin thuộc bộ sưu tập (trang danh mục giữ nguyên)', () => {
    expect(buildWhere({ sort: 'newest', page: 1, pageSize: 20 })).toMatchObject(
      {
        status: 'PUBLISHED',
        showcase: { is: null },
      },
    );
  });

  it('nhãn JSON lạ trong database không lọt ra API', () => {
    expect(
      parseShowcaseBadges([
        { kind: 'verified', label: 'A' },
        { kind: 'x', label: 'B' },
        'c',
        null,
        { kind: 'rent' },
      ]),
    ).toEqual([{ kind: 'verified', label: 'A' }]);
    expect(parseShowcaseBadges({ kind: 'rent' })).toEqual([]);
  });
});
