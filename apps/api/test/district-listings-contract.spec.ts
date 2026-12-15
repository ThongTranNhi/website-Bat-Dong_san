import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { locationForDistrict } from '../src/modules/real-estate/catalog-import/website-catalog.js';
import {
  loadWebsiteDistricts,
  type SeedDistrictListing,
  websiteDistrictListings,
} from '../src/modules/real-estate/catalog-import/website-districts.js';
import { toDistrictListingView } from '../src/modules/real-estate/district-pages/district-listing-views.js';
import type { DistrictListingRecord } from '../src/modules/real-estate/district-pages/district-listings.query.js';
import { buildWhere } from '../src/modules/real-estate/listings/prisma-public-listings.query.js';

/**
 * Hợp đồng trang quận ↔ backend: tin mà district-data.js sinh cho 4 trang quận, sau khi nạp vào
 * database và đọc qua GET /districts/:quận/listings, phải được dist/district-api.js dựng lại y hệt
 * (vị trí bản đồ làm tròn 6 chữ số thập phân như cột Decimal(9, 6)).
 */
const DIST = resolve(import.meta.dirname, '..', '..', '..', 'dist');
const read = (file: string) => readFileSync(resolve(DIST, file), 'utf8');

const districts = loadWebsiteDistricts(read('district-data.js'));
const seeds = websiteDistrictListings(districts);

interface DistrictApi {
  toItem(view: unknown): Record<string, unknown>;
  sameListings(a: unknown[], b: unknown[]): boolean;
}

function loadApi(): DistrictApi {
  const window: { AsteriaDistrictApi?: DistrictApi } = {};
  runInNewContext(read('district-api.js'), {
    window,
    setTimeout,
    clearTimeout,
  });
  return window.AsteriaDistrictApi!;
}

const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** Bản ghi PrismaDistrictListingsQuery trả về cho một tin đã nạp. */
function asStored(seed: SeedDistrictListing): DistrictListingRecord {
  const { revision: r, placement } = seed;
  return {
    slug: seed.slug,
    code: seed.code,
    isVerified: seed.isVerified,
    title: r.title,
    projectName: r.projectName,
    address: r.publicAddress,
    priceAmount: Number(r.priceAmount),
    priceUnit: r.priceUnit,
    bedrooms: r.bedrooms,
    bathrooms: r.bathrooms,
    area: r.area,
    photoUrls: r.photoUrls,
    map: { lat: r.mapLatitude, lng: r.mapLongitude },
    sortOrder: placement.sortOrder,
    typeLabel: placement.typeLabel,
    has3dTour: placement.has3dTour,
    isFeatured: placement.isFeatured,
  };
}

const round6 = (value: number) => Number(value.toFixed(6));

describe('Hợp đồng trang quận ↔ API (dist/district-api.js)', () => {
  it('4 trang quận với đúng số tin website đang hiển thị', () => {
    expect(districts.map((d) => [d.slug, d.name, d.listings.length])).toEqual([
      ['thao-dien', 'Thảo Điền', 124],
      ['thu-thiem', 'Thủ Thiêm', 86],
      ['phu-my-hung', 'Phú Mỹ Hưng', 97],
      ['quan-1', 'Quận 1', 53],
    ]);
    expect(seeds).toHaveLength(360);
    expect(new Set(seeds.map((s) => s.slug)).size).toBe(360);
  });

  it('mỗi tin đi qua database và API được dựng lại y hệt tin website sinh ra', () => {
    const api = loadApi();
    for (const district of districts) {
      const rebuilt = seeds
        .filter((s) => s.placement.districtSlug === district.slug)
        .map((seed) =>
          plain(api.toItem(plain(toDistrictListingView(asStored(seed))))),
        );
      const expected = district.listings.map((item) => ({
        ...plain(item),
        lat: round6(item.lat),
        lng: round6(item.lng),
      }));
      expect(rebuilt).toEqual(expected);
      // district.js không vẽ lại khi API trả đúng dữ liệu đang hiển thị.
      expect(api.sameListings(rebuilt, plain(district.listings))).toBe(true);
    }
  });

  it('khác biệt thật (ví dụ giá) thì được nhận ra để vẽ lại', () => {
    const api = loadApi();
    const listings = plain(districts[0]!.listings);
    const changed = listings.map((item, i) =>
      i === 0 ? { ...item, price: item.price + 1 } : item,
    );
    expect(api.sameListings(changed, listings)).toBe(false);
  });

  it('khu vực và danh mục nội bộ', () => {
    for (const seed of seeds) {
      const district = districts.find(
        (d) => d.slug === seed.placement.districtSlug,
      )!;
      expect(seed.locationCode).toBe(locationForDistrict(district.name).code);
      expect(seed.categorySlug).toBe(
        seed.placement.typeLabel.includes('Biệt thự')
          ? 'ban-nha-biet-thu-lien-ke'
          : 'ban-can-ho-chung-cu',
      );
    }
  });

  it('dữ liệu nạp vừa ràng buộc cột của database', () => {
    for (const seed of seeds) {
      const { revision: r, placement: p } = seed;
      expect(seed.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      const limits: [string, number][] = [
        [seed.code, 30],
        [r.title, 150],
        [r.publicAddress, 255],
        [r.projectName, 150],
        [p.typeLabel, 80],
        [r.photoUrls[0]!, 500],
      ];
      for (const [value, max] of limits) {
        expect(value.trim().length).toBeGreaterThan(0);
        expect(value.length).toBeLessThanOrEqual(max);
      }
      expect(Math.abs(r.mapLatitude)).toBeLessThanOrEqual(90);
      expect(Math.abs(r.mapLongitude)).toBeLessThanOrEqual(180);
      expect(r.priceAmount > 0n).toBe(true);
    }
  });

  it('danh sách tin công khai loại tin trang quận (trang danh mục giữ nguyên)', () => {
    expect(buildWhere({ sort: 'newest', page: 1, pageSize: 20 })).toMatchObject(
      { districtPlacement: { is: null } },
    );
  });
});
