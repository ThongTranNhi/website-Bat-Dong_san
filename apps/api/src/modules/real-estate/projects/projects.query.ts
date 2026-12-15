/** Nhãn trên ảnh thẻ dự án. `kind` quyết định màu nhãn trên website. */
export const PROJECT_BADGE_KINDS = [
  'f1',
  'promo',
  'exclusive',
  'verified',
] as const;
export type ProjectBadgeKind = (typeof PROJECT_BADGE_KINDS)[number];

export interface ProjectBadge {
  kind: ProjectBadgeKind;
  label: string;
}

/** Chuyên viên của doanh nghiệp phụ trách dự án. Không phải chủ nhà. */
export interface ProjectAdvisor {
  name: string;
  phone: string;
  title: string | null;
  avatarUrl: string | null;
}

/** Dự án công khai: toàn bộ là nội dung doanh nghiệp đăng, không có dữ liệu cá nhân của chủ nhà. */
export interface ProjectRecord {
  slug: string;
  title: string;
  developerName: string;
  address: string;
  exactAddress: string;
  mapQuery: string;
  priceText: string;
  priceFromAmount: number;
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
  advisor: ProjectAdvisor | null;
  floorplanUrl: string | null;
  photoUrls: string[];
  cardImageUrl: string | null;
  cardBadges: ProjectBadge[];
  cardPhotoCount: number | null;
  cardSpecs: string[];
  homepageOrder: number | null;
}

/** Port đọc dự án công khai: chỉ dự án đang hoạt động. */
export abstract class ProjectsQuery {
  /** Theo thứ tự băng chuyền trang chủ; dự án không có trong băng chuyền xếp sau, theo slug. */
  abstract listActive(): Promise<ProjectRecord[]>;
  abstract findActiveBySlug(slug: string): Promise<ProjectRecord | null>;
}
