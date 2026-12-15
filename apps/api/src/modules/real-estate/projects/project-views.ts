import type {
  ProjectAdvisor,
  ProjectBadge,
  ProjectRecord,
} from './projects.query.js';

/** Dự án như API công khai trả về: đủ để website dựng thẻ trang chủ và cửa sổ chi tiết. */
export interface ProjectView {
  slug: string;
  title: string;
  developerName: string;
  address: string;
  exactAddress: string;
  mapQuery: string;
  price: { text: string; fromAmount: number; perSqmText: string };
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
  description: string[];
  amenities: string[];
  advisor: ProjectAdvisor | null;
  floorplanUrl: string | null;
  photoUrls: string[];
  /** Thẻ trên trang chủ; null khi dự án không có thẻ riêng. */
  card: {
    imageUrl: string;
    badges: ProjectBadge[];
    photoCount: number | null;
    specs: string[];
    order: number | null;
  } | null;
}

export function toProjectView(record: ProjectRecord): ProjectView {
  return {
    slug: record.slug,
    title: record.title,
    developerName: record.developerName,
    address: record.address,
    exactAddress: record.exactAddress,
    mapQuery: record.mapQuery,
    price: {
      text: record.priceText,
      fromAmount: record.priceFromAmount,
      perSqmText: record.pricePerSqmText,
    },
    salesStatus: record.salesStatus,
    promo: record.promo,
    policy: record.policy,
    areaText: record.areaText,
    roomsText: record.roomsText,
    viewText: record.viewText,
    doorText: record.doorText,
    legalText: record.legalText,
    furnishText: record.furnishText,
    floorText: record.floorText,
    feeText: record.feeText,
    description: record.descriptionParagraphs,
    amenities: record.amenities,
    advisor: record.advisor,
    floorplanUrl: record.floorplanUrl,
    photoUrls: record.photoUrls,
    card: record.cardImageUrl
      ? {
          imageUrl: record.cardImageUrl,
          badges: record.cardBadges,
          photoCount: record.cardPhotoCount,
          specs: record.cardSpecs,
          order: record.homepageOrder,
        }
      : null,
  };
}
