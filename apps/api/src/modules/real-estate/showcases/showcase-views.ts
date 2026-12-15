import type { PriceUnit, TransactionType } from '../shared/listing-types.js';
import type {
  ShowcaseAdvisor,
  ShowcaseBadge,
  ShowcaseRecord,
} from './showcases.query.js';

/** Các đoạn của mô tả tin được lưu cách nhau bằng một dòng trống. */
export const DESCRIPTION_PARAGRAPH_SEPARATOR = '\n\n';

/** Tin trong bộ sưu tập như API công khai trả về: đủ để website dựng thẻ và cửa sổ chi tiết. */
export interface ShowcaseView {
  slug: string;
  transactionType: TransactionType;
  title: string;
  developerName: string;
  address: string;
  price: {
    text: string;
    amount: number | null;
    unit: PriceUnit;
    perSqmText: string;
  };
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
  advisor: ShowcaseAdvisor | null;
  floorplanUrl: string | null;
  photoUrls: string[];
  card: {
    imageUrl: string;
    badges: ShowcaseBadge[];
    photoCount: number | null;
    specs: string[];
  };
  order: number;
}

export function toShowcaseView(record: ShowcaseRecord): ShowcaseView {
  return {
    slug: record.slug,
    transactionType: record.transactionType,
    title: record.title,
    developerName: record.developerName,
    address: record.address,
    price: {
      text: record.priceText,
      amount: record.priceAmount,
      unit: record.priceUnit,
      perSqmText: record.pricePerSqmText,
    },
    salesStatus: record.salesStatus,
    promo: record.promo,
    policy: record.policy,
    areaText: record.areaText,
    roomsText: record.roomsText,
    viewText: record.viewText,
    doorText: record.doorText,
    legalText: record.legalNote ?? '',
    furnishText: record.furnishText,
    floorText: record.floorText,
    feeText: record.feeText,
    description: record.description.split(DESCRIPTION_PARAGRAPH_SEPARATOR),
    amenities: record.amenities,
    advisor: record.advisor,
    floorplanUrl: record.floorplanUrl,
    photoUrls: record.photoUrls,
    card: {
      imageUrl: record.cardImageUrl,
      badges: record.cardBadges,
      photoCount: record.cardPhotoCount,
      specs: record.cardSpecs,
    },
    order: record.sortOrder,
  };
}
