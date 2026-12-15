import { runInNewContext } from 'node:vm';
import type {
  ProjectBadge,
  ProjectBadgeKind,
} from '../projects/projects.query.js';
import { PROJECT_BADGE_KINDS } from '../projects/projects.query.js';
import { advisorCode, type SeedAdvisor } from './website-catalog.js';

/**
 * Dự án đang hiển thị trên trang chủ website và cách ánh xạ sang bảng projects. Hàm thuần, không
 * truy cập database, để test đối chiếu được.
 *
 * Nguồn: PROPERTIES_DB trong dist/app.js (cửa sổ chi tiết) và các thẻ `.project-card` trong
 * dist/index.html (băng chuyền "Dự án F1"). Website là chuẩn, trừ chuyên viên: theo quyết định của
 * chủ dự án, mọi dự án dùng một trong 4 chuyên viên thống nhất (xem ADVISOR_BY_AVATAR).
 */

export interface WebsiteAdvisorDetail {
  name: string;
  phone: string;
  avatar: string;
  rating?: string;
  deals?: string;
}

/** Một mục của PROPERTIES_DB (app.js). */
export interface WebsiteProperty {
  id: string;
  title: string;
  developer: string;
  address: string;
  exactAddress: string;
  mapQuery: string;
  price: string;
  priceNum: number;
  priceSqm: string;
  status: string;
  promo: string;
  policy: string;
  area: string;
  rooms: string;
  view: string;
  door: string;
  legal: string;
  furnish: string;
  floor: string;
  fee: string;
  desc: string[];
  amenities: string[];
  advisor: WebsiteAdvisorDetail;
  floorplan: string;
  photos: string[];
}

/** Thẻ dự án trên trang chủ (index.html), đúng chữ đang hiển thị. */
export interface WebsiteProjectCard {
  id: string;
  imageUrl: string;
  imageAlt: string;
  badges: ProjectBadge[];
  photoCount: number;
  developer: string;
  title: string;
  location: string;
  specs: string[];
  price: string;
  pricePerSqm: string;
  policyTag: string;
}

/** Tìm đối tượng literal `{...}` ngay sau `marker` (bỏ qua ngoặc nằm trong chuỗi). */
function extractObjectLiteral(source: string, marker: string): string {
  const start = source.indexOf(marker);
  if (start < 0) throw new Error(`Không tìm thấy "${marker}"`);
  const open = source.indexOf('{', start);
  let depth = 0;
  let quote: string | null = null;
  for (let i = open; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') quote = ch;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) return source.slice(open, i + 1);
  }
  throw new Error(`Đối tượng sau "${marker}" không đóng ngoặc`);
}

/** Đọc PROPERTIES_DB từ app.js trong sandbox riêng (không có quyền truy cập Node). */
export function loadWebsiteProperties(
  appSource: string,
): Record<string, WebsiteProperty> {
  const literal = extractObjectLiteral(appSource, 'const PROPERTIES_DB = {');
  const value = runInNewContext(
    `(${literal})`,
    {},
    { timeout: 5_000 },
  ) as unknown;
  return JSON.parse(JSON.stringify(value)) as Record<string, WebsiteProperty>;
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

/** Đọc các thẻ `.project-card` của trang chủ theo đúng thứ tự xuất hiện. */
export function parseProjectCards(indexHtml: string): WebsiteProjectCard[] {
  const cards: WebsiteProjectCard[] = [];
  const pattern =
    /<article class="prop-card project-card" data-prop-id="([^"]+)">([\s\S]*?)<\/article>/g;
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
      if (!PROJECT_BADGE_KINDS.includes(kind as ProjectBadgeKind)) {
        throw new Error(`Thẻ ${id}: loại nhãn lạ "${kind}"`);
      }
      return { kind: kind as ProjectBadgeKind, label: decodeHtml(label ?? '') };
    });
    const specsRow = match(
      block,
      /prop-specs-row">([\s\S]*?)<\/div>/,
      'thông số',
      id,
    );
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
      developer: textOf(
        match(block, /prop-developer">([\s\S]*?)<\/div>/, 'chủ đầu tư', id),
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
      policyTag: textOf(
        match(block, /prop-policy-tag">([\s\S]*?)<\/span>/, 'chính sách', id),
      ),
    });
  }
  return cards;
}

/**
 * Chuyên viên thống nhất (đã có trong bảng advisors từ trang danh mục), nhận diện theo ảnh đại diện
 * mà website đang gắn cho từng người. Tên/số điện thoại trong cửa sổ chi tiết cũ được thay bằng
 * thông tin của chuyên viên này.
 */
export const ADVISOR_BY_AVATAR: Record<string, string> = {
  'assets/advisor-tuan-anh.jpg': 'dang-tuan-anh',
  'assets/advisor-thi-mai.jpg': 'nguyen-thi-mai',
  'assets/advisor-hoang-long.jpg': 'le-hoang-long',
  'assets/advisor-quynh-chi.jpg': 'vo-quynh-chi',
};

/** Ảnh đại diện của từng chuyên viên thống nhất. */
export function advisorAvatars(): Map<string, string> {
  return new Map(
    Object.entries(ADVISOR_BY_AVATAR).map(([avatar, code]) => [code, avatar]),
  );
}

export function canonicalAdvisorCode(
  advisor: WebsiteAdvisorDetail,
  projectId: string,
): string {
  const code = ADVISOR_BY_AVATAR[advisor.avatar];
  if (!code)
    throw new Error(
      `Dự án ${projectId}: không nhận diện được chuyên viên (${advisor.avatar})`,
    );
  return code;
}

/** Kiểm tra 4 chuyên viên thống nhất đều có trong danh sách chuyên viên của trang danh mục. */
export function assertCanonicalAdvisors(advisors: SeedAdvisor[]): void {
  const codes = new Set(advisors.map((advisor) => advisor.code));
  for (const code of Object.values(ADVISOR_BY_AVATAR)) {
    if (!codes.has(code))
      throw new Error(`Thiếu chuyên viên ${code} trong catalog-data.js`);
  }
  for (const advisor of advisors) {
    if (
      advisorCode({
        name: advisor.name,
        phone: advisor.phone,
        role: advisor.title,
      }) !== advisor.code
    ) {
      throw new Error(`Mã chuyên viên ${advisor.code} không khớp tên`);
    }
  }
}

const DEVELOPER_PREFIX = 'CĐT: ';
const PRICE_UNIT = 1_000_000_000; // giá dự án trên website tính bằng tỷ

export interface SeedProject {
  slug: string;
  title: string;
  developerName: string;
  address: string;
  exactAddress: string;
  mapQuery: string;
  priceText: string;
  priceFromAmount: bigint;
  pricePerSqmText: string;
  salesStatus: string;
  promo: string;
  policy: string;
  areaText: string;
  roomsText: string;
  viewText: string;
  doorText: string;
  legalText: string;
  furnishText: string;
  floorText: string;
  feeText: string;
  descriptionParagraphs: string[];
  amenities: string[];
  advisorCode: string;
  floorplanUrl: string;
  photoUrls: string[];
  cardImageUrl: string | null;
  cardBadges: ProjectBadge[];
  cardPhotoCount: number | null;
  cardSpecs: string[];
  homepageOrder: number | null;
}

/**
 * Một dự án website → bản ghi projects. `slug` là khóa của mục trong PROPERTIES_DB (trường `id` bên
 * trong không được website dùng, và ở 3 dự án nổi bật nó trỏ nhầm sang p-2, p-17, p-4). `card` là thẻ trên trang chủ (nếu có); nội dung thẻ phải
 * trùng với cửa sổ chi tiết ở mọi trường hai bên cùng hiển thị.
 */
export function toSeedProject(
  slug: string,
  property: WebsiteProperty,
  card: WebsiteProjectCard | undefined,
  homepageOrder: number | null,
): SeedProject {
  if (!property.developer.startsWith(DEVELOPER_PREFIX)) {
    throw new Error(
      `Dự án ${slug}: chủ đầu tư không bắt đầu bằng "${DEVELOPER_PREFIX}"`,
    );
  }
  if (card) {
    const shared: [string, string, string][] = [
      ['tiêu đề', card.title, property.title],
      ['mô tả ảnh', card.imageAlt, property.title],
      ['chủ đầu tư', card.developer, property.developer],
      ['vị trí', card.location, property.address],
      ['giá', card.price, property.price],
      ['giá/m²', card.pricePerSqm, property.priceSqm],
      ['chính sách', card.policyTag, property.promo],
    ];
    for (const [what, onCard, inDetail] of shared) {
      if (onCard !== inDetail) {
        throw new Error(`Dự án ${slug}: ${what} trên thẻ khác cửa sổ chi tiết`);
      }
    }
  }
  return {
    slug: slug,
    title: property.title,
    developerName: property.developer.slice(DEVELOPER_PREFIX.length),
    address: property.address,
    exactAddress: property.exactAddress,
    mapQuery: property.mapQuery,
    priceText: property.price,
    priceFromAmount: BigInt(Math.round(property.priceNum * PRICE_UNIT)),
    pricePerSqmText: property.priceSqm,
    salesStatus: property.status,
    promo: property.promo,
    policy: property.policy,
    areaText: property.area,
    roomsText: property.rooms,
    viewText: property.view,
    doorText: property.door,
    legalText: property.legal,
    furnishText: property.furnish,
    floorText: property.floor,
    feeText: property.fee,
    descriptionParagraphs: property.desc,
    amenities: property.amenities,
    advisorCode: canonicalAdvisorCode(property.advisor, slug),
    floorplanUrl: property.floorplan,
    photoUrls: property.photos,
    cardImageUrl: card?.imageUrl ?? null,
    cardBadges: card?.badges ?? [],
    cardPhotoCount: card?.photoCount ?? null,
    cardSpecs: card?.specs ?? [],
    homepageOrder,
  };
}

/** Các mục của PROPERTIES_DB là dự án: có thẻ "Dự án F1" trên trang chủ, hoặc là dự án nổi bật có tên. */
export const FEATURED_PROJECT_IDS = [
  'the-opusk',
  'van-phuc-city',
  'sunrise-riverside',
] as const;

/** Dự án theo thứ tự trang chủ: các thẻ "Dự án F1" trước (thứ tự 10, 20, ...), rồi dự án nổi bật. */
export function websiteProjects(
  properties: Record<string, WebsiteProperty>,
  cards: WebsiteProjectCard[],
): SeedProject[] {
  const seen = new Set<string>();
  const projects = cards.map((card, index) => {
    const property = properties[card.id];
    if (!property)
      throw new Error(`Thẻ ${card.id} không có trong PROPERTIES_DB`);
    if (seen.has(card.id)) throw new Error(`Thẻ ${card.id} bị lặp`);
    seen.add(card.id);
    return toSeedProject(card.id, property, card, (index + 1) * 10);
  });
  for (const id of FEATURED_PROJECT_IDS) {
    const property = properties[id];
    if (!property)
      throw new Error(`Thiếu dự án nổi bật ${id} trong PROPERTIES_DB`);
    projects.push(toSeedProject(id, property, undefined, null));
  }
  return projects;
}
