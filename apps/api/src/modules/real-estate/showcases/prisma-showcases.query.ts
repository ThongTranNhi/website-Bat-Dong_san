import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import { notExpiredWhere } from '../shared/live-listing.js';
import {
  SHOWCASE_BADGE_KINDS,
  type ShowcaseBadge,
  type ShowcaseRecord,
  ShowcasesQuery,
} from './showcases.query.js';

/** Chỉ chọn cột công khai của tin: không có member, property, địa chỉ đầy đủ, tọa độ hay chủ nhà. */
const SHOWCASE_SELECT = {
  sortOrder: true,
  developerName: true,
  priceText: true,
  pricePerSqmText: true,
  salesStatus: true,
  promo: true,
  policy: true,
  areaText: true,
  roomsText: true,
  viewText: true,
  doorText: true,
  furnishText: true,
  floorText: true,
  feeText: true,
  amenities: true,
  floorplanUrl: true,
  cardImageUrl: true,
  cardBadges: true,
  cardPhotoCount: true,
  cardSpecs: true,
  listing: {
    select: {
      slug: true,
      transactionType: true,
      advisor: {
        select: {
          name: true,
          phone: true,
          title: true,
          avatarUrl: true,
          isActive: true,
        },
      },
      currentApprovedRevision: {
        select: {
          title: true,
          description: true,
          priceAmount: true,
          priceUnit: true,
          publicAddress: true,
          legalNote: true,
          photoUrls: true,
        },
      },
    },
  },
} satisfies Prisma.ListingShowcaseSelect;

type ShowcaseRow = Prisma.ListingShowcaseGetPayload<{
  select: typeof SHOWCASE_SELECT;
}>;

/** Chỉ nhận nhãn đúng dạng { kind, label }; dữ liệu JSON lạ bị bỏ qua thay vì trả ra API. */
export function parseShowcaseBadges(value: unknown): ShowcaseBadge[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((badge: unknown) => {
    if (typeof badge !== 'object' || badge === null) return [];
    const { kind, label } = badge as Record<string, unknown>;
    return typeof label === 'string' &&
      SHOWCASE_BADGE_KINDS.includes(kind as ShowcaseBadge['kind'])
      ? [{ kind: kind as ShowcaseBadge['kind'], label }]
      : [];
  });
}

function toRecord(row: ShowcaseRow): ShowcaseRecord | null {
  const { listing, cardBadges, ...presentation } = row;
  const revision = listing.currentApprovedRevision;
  // Revision đã duyệt luôn đủ dữ liệu (check constraint); kiểm tra lại để kiểu dữ liệu chặt chẽ.
  if (
    !listing.slug ||
    !revision?.title ||
    !revision.description ||
    !revision.publicAddress
  ) {
    return null;
  }
  const advisor = listing.advisor;
  return {
    slug: listing.slug,
    transactionType: listing.transactionType,
    title: revision.title,
    address: revision.publicAddress,
    description: revision.description,
    priceAmount:
      revision.priceAmount === null ? null : Number(revision.priceAmount),
    priceUnit: revision.priceUnit ?? 'TOTAL',
    legalNote: revision.legalNote,
    photoUrls: revision.photoUrls,
    advisor:
      advisor && advisor.isActive
        ? {
            name: advisor.name,
            phone: advisor.phone,
            title: advisor.title,
            avatarUrl: advisor.avatarUrl,
          }
        : null,
    ...presentation,
    cardBadges: parseShowcaseBadges(cardBadges),
  };
}

@Injectable()
export class PrismaShowcasesQuery extends ShowcasesQuery {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    super();
  }

  async listCollection(collection: string): Promise<ShowcaseRecord[]> {
    const rows = await this.prisma.listingShowcase.findMany({
      // Một câu SQL cho tin + revision đã duyệt (Supabase ở xa: tránh mỗi tầng quan hệ một lượt đi về).
      relationLoadStrategy: 'join',
      where: {
        collection,
        isActive: true,
        listing: {
          status: 'PUBLISHED',
          currentApprovedRevisionId: { not: null },
          ...notExpiredWhere(),
        },
      },
      select: SHOWCASE_SELECT,
      orderBy: [{ sortOrder: 'asc' }, { listingId: 'asc' }],
    });
    return rows.flatMap((row) => {
      const record = toRecord(row);
      return record ? [record] : [];
    });
  }
}
