import { runInNewContext } from 'node:vm';
import type {
  LegalStatus,
  PriceUnit,
  TransactionType,
} from '../shared/listing-types.js';
import {
  DISTRICT_PAGE_SLUGS,
  type DistrictPageSlug,
} from '../district-pages/district-listings.query.js';
import { COMPANY_OWNER, locationForDistrict } from './website-catalog.js';

/**
 * Tin trên 4 trang quận của website và cách ánh xạ sang tin đã duyệt + xếp đặt trang quận. Hàm
 * thuần, không truy cập database, để test đối chiếu được.
 *
 * Nguồn: dist/district-data.js. Website sinh tin của từng quận bằng generateDistrictListings();
 * hàm đó được chạy nguyên bản trong sandbox, nên tin nạp vào đúng là tin đang hiển thị.
 * Thông tin giới thiệu quận (mô tả, tâm bản đồ, danh sách dự án) là nội dung trang, giữ ở website.
 */

/** Một tin do website sinh ra (district-data.js), đúng thứ tự trường của website. */
export interface WebsiteDistrictListing {
  id: string;
  code: string;
  title: string;
  projectName: string;
  type: string;
  address: string;
  /** Tỷ đồng. */
  price: number;
  /** Triệu đồng/m², website tự tính từ giá và diện tích. */
  priceM2: number;
  beds: number;
  baths: number;
  area: number;
  image: string;
  lat: number;
  lng: number;
  has3D: boolean;
  verified: boolean;
  featured: boolean;
}

export interface WebsiteDistrict {
  slug: DistrictPageSlug;
  name: string;
  listings: WebsiteDistrictListing[];
}

/** Chạy district-data.js trong sandbox riêng (không có quyền truy cập Node) và lấy tin từng quận. */
export function loadWebsiteDistricts(source: string): WebsiteDistrict[] {
  const sandbox: { result?: unknown } = {};
  runInNewContext(
    `${source}
;result = Object.keys(DISTRICT_DATA).map(function (key) {
  return { slug: key, name: DISTRICT_DATA[key].name, listings: generateDistrictListings(key) };
});`,
    sandbox,
    { timeout: 5_000 },
  );
  // Đưa về object thuần của context hiện tại (so sánh deep-equal giữa hai context không ổn định).
  const districts = JSON.parse(JSON.stringify(sandbox.result)) as {
    slug: string;
    name: string;
    listings: WebsiteDistrictListing[];
  }[];
  const slugs = districts.map((district) => district.slug);
  if (JSON.stringify(slugs) !== JSON.stringify(DISTRICT_PAGE_SLUGS)) {
    throw new Error(`Trang quận của website khác dự kiến: ${slugs.join(', ')}`);
  }
  return districts as WebsiteDistrict[];
}

const SALE_UNIT = 1_000_000_000; // giá trên trang quận tính bằng tỷ
/** Danh mục nội bộ của tin (trang quận không hiển thị danh mục). */
const VILLA_CATEGORY = 'ban-nha-biet-thu-lien-ke';
const APARTMENT_CATEGORY = 'ban-can-ho-chung-cu';
const PUBLISHED_FROM = new Date('2026-12-15T06:00:00.000Z');
/** Vị trí bản đồ lưu 6 chữ số thập phân (Decimal(9, 6)). */
const roundCoordinate = (value: number) => Number(value.toFixed(6));

export interface SeedDistrictListing {
  slug: string;
  code: string;
  isVerified: boolean;
  transactionType: TransactionType;
  categorySlug: string;
  locationCode: string;
  publishedAt: Date;
  revision: {
    title: string;
    description: string;
    priceAmount: bigint;
    priceUnit: PriceUnit;
    publicAddress: string;
    fullAddress: string;
    area: number;
    bedrooms: number;
    bathrooms: number;
    legalStatus: LegalStatus;
    projectName: string;
    photoUrls: string[];
    mapLatitude: number;
    mapLongitude: number;
    ownerName: string;
    ownerPhone: string;
  };
  placement: {
    districtSlug: DistrictPageSlug;
    sortOrder: number;
    typeLabel: string;
    has3dTour: boolean;
    isFeatured: boolean;
  };
}

/**
 * Một tin trang quận → tin đã duyệt + xếp đặt. Giá/m² không lưu: website tính lại từ giá và diện
 * tích (kiểm tra ở đây để chắc chắn dựng lại được y hệt).
 */
export function toSeedDistrictListing(
  district: WebsiteDistrict,
  item: WebsiteDistrictListing,
  position: number,
  publishedOffset: number,
): SeedDistrictListing {
  const id = item.id;
  if (Math.round((item.price * 1000) / item.area) !== item.priceM2) {
    throw new Error(
      `Tin ${id}: giá/m² không tính lại được từ giá và diện tích`,
    );
  }
  if (!item.image || !(item.area > 0) || !(item.price > 0)) {
    throw new Error(`Tin ${id}: thiếu ảnh, diện tích hoặc giá`);
  }
  if (
    !Number.isInteger(item.beds) ||
    !Number.isInteger(item.baths) ||
    !Number.isInteger(item.area)
  ) {
    throw new Error(`Tin ${id}: số phòng hoặc diện tích không phải số nguyên`);
  }
  return {
    slug: id,
    code: item.code,
    isVerified: item.verified,
    transactionType: 'SALE',
    categorySlug: item.type.includes('Biệt thự')
      ? VILLA_CATEGORY
      : APARTMENT_CATEGORY,
    locationCode: locationForDistrict(district.name).code,
    // Giảm dần theo thứ tự trang, giống cách nạp tin của trang danh mục.
    publishedAt: new Date(PUBLISHED_FROM.getTime() - publishedOffset * 1_000),
    revision: {
      title: item.title,
      // Trang quận không có mô tả riêng; revision đã duyệt bắt buộc có mô tả nên dùng tiêu đề.
      description: item.title,
      priceAmount: BigInt(Math.round(item.price * SALE_UNIT)),
      priceUnit: 'TOTAL',
      publicAddress: item.address,
      fullAddress: item.address,
      area: item.area,
      bedrooms: item.beds,
      bathrooms: item.baths,
      legalStatus: 'PINK_BOOK',
      projectName: item.projectName,
      photoUrls: [item.image],
      mapLatitude: roundCoordinate(item.lat),
      mapLongitude: roundCoordinate(item.lng),
      ownerName: COMPANY_OWNER.name,
      ownerPhone: COMPANY_OWNER.phone,
    },
    placement: {
      districtSlug: district.slug,
      sortOrder: (position + 1) * 10,
      typeLabel: item.type,
      has3dTour: item.has3D,
      isFeatured: item.featured,
    },
  };
}

/** Mọi tin của 4 trang quận, theo thứ tự quận rồi thứ tự trong trang. */
export function websiteDistrictListings(
  districts: WebsiteDistrict[],
): SeedDistrictListing[] {
  const seen = new Set<string>();
  let offset = 0;
  return districts.flatMap((district) =>
    district.listings.map((item, index) => {
      if (seen.has(item.id)) throw new Error(`Tin ${item.id} bị lặp`);
      seen.add(item.id);
      return toSeedDistrictListing(district, item, index, offset++);
    }),
  );
}
