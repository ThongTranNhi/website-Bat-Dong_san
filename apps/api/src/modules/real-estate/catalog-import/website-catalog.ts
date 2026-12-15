import { runInNewContext } from 'node:vm';
import type {
  LegalStatus,
  LocationLevel,
  PriceUnit,
  TransactionType,
} from '../shared/listing-types.js';

/**
 * Dữ liệu tin đang hiển thị trên website (dist/catalog-data.js) và cách ánh xạ sang bản ghi
 * trong database. Chỉ là hàm thuần: không truy cập database, để test đối chiếu được.
 *
 * Website là chuẩn: mọi trường website hiển thị phải dựng lại được y hệt từ API
 * (xem dist/catalog-api.js và test/catalog-listings-contract.spec.ts).
 */

export interface WebsiteAdvisor {
  name: string;
  phone: string;
  role: string;
}

export interface WebsiteCatalogItem {
  id: string;
  code: string;
  categorySlug: string;
  categoryTitle: string;
  group: string;
  groupLabel: string;
  title: string;
  project: string;
  location: string;
  district: string;
  lat: number;
  lng: number;
  priceNum: number;
  priceDisplay: string;
  pricePerSqm: string;
  isRent: boolean;
  areaNum: number;
  areaDisplay: string;
  specs: string;
  badge: string;
  verified: boolean;
  photo: string;
  gallery: string[];
  advisor: WebsiteAdvisor;
  legal: string;
  description: string;
}

export interface WebsiteCatalogConfig {
  slug: string;
  group: string;
  title: string;
  isRent: boolean;
  unitPrice: string;
}

export interface WebsiteCatalog {
  configs: WebsiteCatalogConfig[];
  bySlug: Record<
    string,
    WebsiteCatalogConfig & { items: WebsiteCatalogItem[] }
  >;
}

/** Chạy catalog-data.js trong sandbox riêng (không có quyền truy cập Node) và lấy window.ASTERIA_CATALOG. */
export function loadWebsiteCatalog(source: string): WebsiteCatalog {
  const sandbox: { window: { ASTERIA_CATALOG?: WebsiteCatalog } } = {
    window: {},
  };
  runInNewContext(source, sandbox, { timeout: 5_000 });
  const catalog = sandbox.window.ASTERIA_CATALOG;
  if (!catalog?.configs || !catalog.bySlug) {
    throw new Error('catalog-data.js không tạo window.ASTERIA_CATALOG');
  }
  // Đưa về object thuần của context hiện tại (so sánh deep-equal giữa hai context không ổn định).
  return JSON.parse(JSON.stringify(catalog)) as WebsiteCatalog;
}

/** Mọi tin theo đúng thứ tự website hiển thị: thứ tự danh mục, rồi thứ tự trong danh mục. */
export function websiteItems(catalog: WebsiteCatalog): WebsiteCatalogItem[] {
  return catalog.configs.flatMap((config) => {
    const entry = catalog.bySlug[config.slug];
    if (!entry) throw new Error(`Thiếu danh mục ${config.slug} trong bySlug`);
    return entry.items;
  });
}

/** Chuyển tên tiếng Việt thành slug: "Thủ Thiêm" → "thu-thiem". */
export function vietnameseSlug(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export interface SeedLocation {
  code: string;
  slug: string;
  name: string;
  level: LocationLevel;
  parentCode: string | null;
}

export const WEBSITE_PROVINCE: SeedLocation = {
  code: 'WEB-HCM',
  slug: 'ho-chi-minh',
  name: 'TP. Hồ Chí Minh',
  level: 'PROVINCE',
  parentCode: null,
};

/** Khu vực "Khác" của website gồm cả tin ngoài TP.HCM (Hồ Tràm, Đà Lạt...), nên là một nút cấp tỉnh riêng. */
const OTHER_DISTRICT = 'Khác';

/**
 * Khu vực website dùng để lọc (item.district) thành location: khu vực nổi bật là cấp quận dưới
 * TP. Hồ Chí Minh, "Khác" là cấp tỉnh riêng. Tên location giữ nguyên tên website.
 */
export function locationForDistrict(district: string): SeedLocation {
  const slug = vietnameseSlug(district);
  if (!slug) throw new Error(`Khu vực không hợp lệ: "${district}"`);
  if (district === OTHER_DISTRICT) {
    return {
      code: 'WEB-KHAC',
      slug,
      name: district,
      level: 'PROVINCE',
      parentCode: null,
    };
  }
  const code = `WEB-HCM-${slug.toUpperCase()}`;
  if (code.length > 20) throw new Error(`Mã location quá dài: ${code}`);
  return {
    code,
    slug,
    name: district,
    level: 'DISTRICT',
    parentCode: WEBSITE_PROVINCE.code,
  };
}

export interface SeedAdvisor {
  code: string;
  name: string;
  phone: string;
  title: string;
  sortOrder: number;
}

export function advisorCode(advisor: WebsiteAdvisor): string {
  return vietnameseSlug(advisor.name);
}

/** Chuyên viên theo thứ tự xuất hiện đầu tiên trên website. */
export function websiteAdvisors(items: WebsiteCatalogItem[]): SeedAdvisor[] {
  const advisors = new Map<string, SeedAdvisor>();
  for (const item of items) {
    const code = advisorCode(item.advisor);
    const existing = advisors.get(code);
    if (
      existing &&
      (existing.phone !== item.advisor.phone ||
        existing.title !== item.advisor.role)
    ) {
      throw new Error(
        `Chuyên viên ${item.advisor.name} có hai thông tin khác nhau`,
      );
    }
    if (!existing) {
      advisors.set(code, {
        code,
        name: item.advisor.name,
        phone: item.advisor.phone,
        title: item.advisor.role,
        sortOrder: (advisors.size + 1) * 10,
      });
    }
  }
  return [...advisors.values()];
}

/** Đơn vị giá của website: bán và dự án tính bằng tỷ, cho thuê tính bằng triệu/tháng. */
const SALE_UNIT = 1_000_000_000;
const RENT_UNIT = 1_000_000;

/**
 * "Chủ nhà" của tin nhập từ website là chính doanh nghiệp: không có dữ liệu cá nhân nào.
 * Các trường này chỉ để thỏa ràng buộc của revision đã duyệt và không bao giờ trả ra API công khai.
 */
export const COMPANY_OWNER = {
  name: 'Asteria Property',
  phone: '02873023456',
} as const;

export interface SeedListing {
  slug: string;
  code: string;
  badge: string;
  isVerified: boolean;
  transactionType: TransactionType;
  categorySlug: string;
  locationCode: string;
  advisorCode: string;
  publishedAt: Date;
  revision: {
    title: string;
    description: string;
    priceAmount: bigint;
    priceUnit: PriceUnit;
    publicAddress: string;
    fullAddress: string;
    area: number;
    legalStatus: LegalStatus;
    projectName: string;
    highlights: string;
    legalNote: string;
    photoUrls: string[];
    mapLatitude: number;
    mapLongitude: number;
    ownerName: string;
    ownerPhone: string;
  };
}

/**
 * Một tin website → dữ liệu listing + revision đã duyệt.
 * `publishedAt` giảm dần theo thứ tự website, để sắp xếp "mới nhất" của API giữ đúng thứ tự đó.
 */
export function toSeedListing(
  item: WebsiteCatalogItem,
  position: number,
  publishedFrom: Date,
): SeedListing {
  const gallery = item.gallery.length > 0 ? item.gallery : [item.photo];
  if (gallery[0] !== item.photo) {
    throw new Error(
      `Tin ${item.id}: ảnh đại diện phải là ảnh đầu tiên của bộ ảnh`,
    );
  }
  const priceAmount = Math.round(
    item.priceNum * (item.isRent ? RENT_UNIT : SALE_UNIT),
  );
  return {
    slug: item.id,
    code: item.code,
    badge: item.badge,
    isVerified: item.verified,
    transactionType: item.isRent ? 'RENT' : 'SALE',
    categorySlug: item.categorySlug,
    locationCode: locationForDistrict(item.district).code,
    advisorCode: advisorCode(item.advisor),
    publishedAt: new Date(publishedFrom.getTime() - position * 1_000),
    revision: {
      title: item.title,
      description: item.description,
      priceAmount: BigInt(priceAmount),
      priceUnit: item.isRent ? 'PER_MONTH' : 'TOTAL',
      publicAddress: item.location,
      fullAddress: item.location,
      area: item.areaNum,
      legalStatus: item.isRent ? 'OTHER' : 'PINK_BOOK',
      projectName: item.project,
      highlights: item.specs,
      legalNote: item.legal,
      photoUrls: gallery,
      mapLatitude: item.lat,
      mapLongitude: item.lng,
      ownerName: COMPANY_OWNER.name,
      ownerPhone: COMPANY_OWNER.phone,
    },
  };
}
