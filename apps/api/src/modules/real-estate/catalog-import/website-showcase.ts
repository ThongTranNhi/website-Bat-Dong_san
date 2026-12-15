import type {
  LegalStatus,
  PriceUnit,
  TransactionType,
} from '../shared/listing-types.js';
import { DESCRIPTION_PARAGRAPH_SEPARATOR } from '../showcases/showcase-views.js';
import {
  SHOWCASE_BADGE_KINDS,
  type ShowcaseBadge,
  type ShowcaseBadgeKind,
} from '../showcases/showcases.query.js';
import {
  COMPANY_OWNER,
  locationForDistrict,
  WEBSITE_PROVINCE,
} from './website-catalog.js';
import {
  canonicalAdvisorCode,
  type WebsiteProperty,
} from './website-projects.js';

/**
 * Băng chuyền "Giỏ hàng độc quyền Asteria" trên trang chủ và cách ánh xạ sang tin đã duyệt +
 * showcase. Hàm thuần, không truy cập database, để test đối chiếu được.
 *
 * Nguồn: các thẻ `.verified-card` trong dist/index.html và mục tương ứng trong PROPERTIES_DB
 * (dist/app.js, cửa sổ chi tiết). Website là chuẩn, trừ chuyên viên: dùng 4 chuyên viên thống nhất.
 * Mỗi tin có một chuyên viên: người ghi trên thẻ (thẻ đã dùng tên thống nhất; cửa sổ chi tiết cũ
 * chỉ xoay vòng 4 người theo thứ tự nên ở nhiều tin không trùng với thẻ).
 * Các tin này chỉ hiện ở trang chủ: không nằm trong danh sách tin của trang danh mục.
 */

export const SHOWCASE_COLLECTION = 'doc-quyen-asteria';

/** Thẻ "Độc quyền" trên trang chủ (index.html), đúng chữ đang hiển thị. */
export interface WebsiteShowcaseCard {
  id: string;
  imageUrl: string;
  imageAlt: string;
  badges: ShowcaseBadge[];
  photoCount: number;
  title: string;
  location: string;
  specs: string[];
  price: string;
  pricePerSqm: string;
  negotiateTag: string;
  agentAvatar: string;
  agentName: string;
}

const decodeHtml = (value: string): string =>
  value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');

const textOf = (html: string): string =>
  decodeHtml(html.replace(/<[^>]+>/g, ''))
    .replace(/\s+/g, ' ')
    .trim();

function match(
  block: string,
  pattern: RegExp,
  what: string,
  id: string,
): string {
  const found = block.match(pattern)?.[1];
  if (found === undefined) throw new Error(`Thẻ ${id}: thiếu ${what}`);
  return found;
}

/** Đọc các thẻ `.verified-card` của trang chủ theo đúng thứ tự xuất hiện. */
export function parseShowcaseCards(indexHtml: string): WebsiteShowcaseCard[] {
  const cards: WebsiteShowcaseCard[] = [];
  const pattern =
    /<article class="prop-card verified-card" data-prop-id="([^"]+)">([\s\S]*?)<\/article>/g;
  for (const [, id, block] of indexHtml.matchAll(pattern)) {
    if (!id || !block) continue;
    const image = block.match(/<img src="([^"]+)" alt="([^"]*)"/);
    if (!image?.[1] || image[2] === undefined)
      throw new Error(`Thẻ ${id}: thiếu ảnh`);
    const badges = [
      ...block.matchAll(
        /<span class="prop-badge badge-([a-z0-9-]+)">([^<]*)<\/span>/g,
      ),
    ].map(([, kind, label]) => {
      if (!SHOWCASE_BADGE_KINDS.includes(kind as ShowcaseBadgeKind)) {
        throw new Error(`Thẻ ${id}: loại nhãn lạ "${kind}"`);
      }
      return {
        kind: kind as ShowcaseBadgeKind,
        label: decodeHtml(label ?? ''),
      };
    });
    const specsRow = match(
      block,
      /prop-specs-row">([\s\S]*?)<\/div>/,
      'thông số',
      id,
    );
    const agent = block.match(
      /<img src="([^"]+)" alt="[^"]*" class="prop-agent-avatar">/,
    );
    if (!agent?.[1]) throw new Error(`Thẻ ${id}: thiếu ảnh chuyên viên`);
    cards.push({
      id,
      imageUrl: image[1],
      imageAlt: decodeHtml(image[2]),
      badges,
      photoCount: Number(
        textOf(
          match(block, /prop-photo-count">([\s\S]*?)<\/span>/, 'số ảnh', id),
        ),
      ),
      title: textOf(
        match(
          block,
          /<h3 class="prop-title"[^>]*>([\s\S]*?)<\/h3>/,
          'tiêu đề',
          id,
        ),
      ),
      location: textOf(
        match(block, /prop-location">([\s\S]*?)<\/p>/, 'vị trí', id),
      ),
      specs: [...specsRow.matchAll(/<span>([^<]*)<\/span>/g)].map(([, spec]) =>
        decodeHtml(spec ?? ''),
      ),
      price: textOf(match(block, /price-val">([\s\S]*?)<\/span>/, 'giá', id)),
      pricePerSqm: textOf(
        match(block, /price-per-m2">([\s\S]*?)<\/span>/, 'giá/m²', id),
      ),
      negotiateTag: textOf(
        match(
          block,
          /prop-tag-negotiate">([\s\S]*?)<\/span>/,
          'nhãn thương lượng',
          id,
        ),
      ),
      agentAvatar: agent[1],
      agentName: textOf(
        match(block, /agent-name">([\s\S]*?)<\/strong>/, 'tên chuyên viên', id),
      ),
    });
  }
  return cards;
}

const DEVELOPER_PREFIX = 'CĐT: ';
const SALE_UNIT = 1_000_000_000; // giá bán trên website tính bằng tỷ
const RENT_UNIT = 1_000_000; // giá thuê tính bằng triệu/tháng
/** Danh mục nội bộ của tin (trang chủ không hiển thị danh mục của các tin này). */
const SALE_CATEGORY = 'gio-hang-doc-quyen';
const RENT_CATEGORY = 'cho-thue-can-ho-chung-cu';
const PUBLISHED_FROM = new Date('2026-12-15T00:00:00.000Z');

/**
 * Khu vực của website theo địa chỉ công khai; địa chỉ ngoài các khu vực nổi bật gắn vào cấp
 * TP. Hồ Chí Minh. Chỉ dùng nội bộ (lọc/báo cáo), trang chủ không hiển thị.
 */
const DISTRICT_RULES: [RegExp, string][] = [
  [/Thảo Điền/, 'Thảo Điền'],
  [/Thủ Thiêm/, 'Thủ Thiêm'],
  [/Quận 1\b/, 'Quận 1'],
  [/Bình Thạnh/, 'Bình Thạnh'],
  [/Quận 7|Phú Mỹ Hưng/, 'Phú Mỹ Hưng'],
];

export function locationCodeForAddress(address: string): string {
  const rule = DISTRICT_RULES.find(([pattern]) => pattern.test(address));
  return rule ? locationForDistrict(rule[1]).code : WEBSITE_PROVINCE.code;
}

export interface SeedShowcase {
  slug: string;
  transactionType: TransactionType;
  categorySlug: string;
  locationCode: string;
  advisorCode: string;
  isVerified: boolean;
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
    legalNote: string;
    photoUrls: string[];
    ownerName: string;
    ownerPhone: string;
  };
  showcase: {
    collection: string;
    sortOrder: number;
    developerName: string;
    priceText: string;
    pricePerSqmText: string;
    salesStatus: string;
    promo: string;
    policy: string;
    areaText: string;
    roomsText: string;
    viewText: string;
    doorText: string;
    furnishText: string;
    floorText: string;
    feeText: string;
    amenities: string[];
    floorplanUrl: string;
    cardImageUrl: string;
    cardBadges: ShowcaseBadge[];
    cardPhotoCount: number;
    cardSpecs: string[];
  };
}

/**
 * Một thẻ "Độc quyền" + mục PROPERTIES_DB → tin đã duyệt + showcase. Nội dung thẻ phải trùng với
 * cửa sổ chi tiết ở mọi trường hai bên cùng hiển thị; địa chỉ chính xác và từ khóa bản đồ của cửa sổ
 * chi tiết phải dựng lại được từ tiêu đề và địa chỉ (website-side, xem projects-api.js).
 */
export function toSeedShowcase(
  card: WebsiteShowcaseCard,
  property: WebsiteProperty,
  position: number,
): SeedShowcase {
  const id = card.id;
  const shared: [string, string, string][] = [
    ['tiêu đề', card.title, property.title],
    ['mô tả ảnh', card.imageAlt, property.title],
    ['vị trí', card.location, property.address],
    ['giá', card.price, property.price],
    ['giá/m²', card.pricePerSqm, property.priceSqm],
    ['nhãn thương lượng', card.negotiateTag, property.promo],
    [
      'địa chỉ chính xác',
      property.exactAddress,
      `${property.title}, ${property.address}, ${WEBSITE_PROVINCE.name}`,
    ],
    [
      'từ khóa bản đồ',
      property.mapQuery,
      `${property.title}, ${property.address}`,
    ],
  ];
  for (const [what, actual, expected] of shared) {
    if (actual !== expected) {
      throw new Error(`Tin ${id}: ${what} không khớp`);
    }
  }
  if (!property.developer.startsWith(DEVELOPER_PREFIX)) {
    throw new Error(
      `Tin ${id}: chủ đầu tư không bắt đầu bằng "${DEVELOPER_PREFIX}"`,
    );
  }
  if (
    property.desc.length === 0 ||
    property.desc.some(
      (paragraph) =>
        !paragraph.trim() ||
        paragraph.includes(DESCRIPTION_PARAGRAPH_SEPARATOR),
    )
  ) {
    throw new Error(`Tin ${id}: mô tả có đoạn rỗng hoặc chứa dòng trống`);
  }
  const area = Number.parseFloat(property.area);
  if (!(area > 0)) throw new Error(`Tin ${id}: không đọc được diện tích`);
  const isRent = /\/tháng/.test(property.price);
  return {
    slug: id,
    transactionType: isRent ? 'RENT' : 'SALE',
    categorySlug: isRent ? RENT_CATEGORY : SALE_CATEGORY,
    locationCode: locationCodeForAddress(property.address),
    advisorCode: canonicalAdvisorCode(
      { name: card.agentName, phone: '', avatar: card.agentAvatar },
      id,
    ),
    isVerified: card.badges.some((badge) => badge.kind === 'verified'),
    // Giảm dần theo thứ tự băng chuyền, giống cách nạp tin của trang danh mục.
    publishedAt: new Date(PUBLISHED_FROM.getTime() - position * 1_000),
    revision: {
      title: property.title,
      description: property.desc.join(DESCRIPTION_PARAGRAPH_SEPARATOR),
      priceAmount: BigInt(
        Math.round(property.priceNum * (isRent ? RENT_UNIT : SALE_UNIT)),
      ),
      priceUnit: isRent ? 'PER_MONTH' : 'TOTAL',
      publicAddress: property.address,
      fullAddress: property.address,
      area,
      legalStatus: isRent ? 'OTHER' : 'PINK_BOOK',
      legalNote: property.legal,
      photoUrls: property.photos,
      ownerName: COMPANY_OWNER.name,
      ownerPhone: COMPANY_OWNER.phone,
    },
    showcase: {
      collection: SHOWCASE_COLLECTION,
      sortOrder: (position + 1) * 10,
      developerName: property.developer.slice(DEVELOPER_PREFIX.length),
      priceText: property.price,
      pricePerSqmText: property.priceSqm,
      salesStatus: property.status,
      promo: property.promo,
      policy: property.policy,
      areaText: property.area,
      roomsText: property.rooms,
      viewText: property.view,
      doorText: property.door,
      furnishText: property.furnish,
      floorText: property.floor,
      feeText: property.fee,
      amenities: property.amenities,
      floorplanUrl: property.floorplan,
      cardImageUrl: card.imageUrl,
      cardBadges: card.badges,
      cardPhotoCount: card.photoCount,
      cardSpecs: card.specs,
    },
  };
}

/** Tin "Độc quyền" theo thứ tự băng chuyền trang chủ. */
export function websiteShowcase(
  properties: Record<string, WebsiteProperty>,
  cards: WebsiteShowcaseCard[],
): SeedShowcase[] {
  const seen = new Set<string>();
  return cards.map((card, index) => {
    const property = properties[card.id];
    if (!property)
      throw new Error(`Thẻ ${card.id} không có trong PROPERTIES_DB`);
    if (seen.has(card.id)) throw new Error(`Thẻ ${card.id} bị lặp`);
    seen.add(card.id);
    return toSeedShowcase(card, property, index);
  });
}
