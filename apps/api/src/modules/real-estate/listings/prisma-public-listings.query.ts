import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import type { LocationLevel, Page } from '../shared/listing-types.js';
import { toPage } from '../shared/listing-types.js';
import { notExpiredWhere } from '../shared/live-listing.js';
import {
  type PublicListingFilter,
  type PublicListingRecord,
  PublicListingsQuery,
  type PublicListingSort,
} from './public-listings.query.js';

const LOCATION_FIELDS = { level: true, slug: true, name: true } as const;

/** Chỉ chọn cột công khai: không có member, property, địa chỉ đầy đủ, tọa độ, chủ nhà hay kiểm duyệt. */
const PUBLIC_SELECT = {
  slug: true,
  transactionType: true,
  publishedAt: true,
  code: true,
  badge: true,
  isVerified: true,
  advisor: {
    select: { name: true, phone: true, title: true, avatarUrl: true },
  },
  currentApprovedRevision: {
    select: {
      title: true,
      description: true,
      priceAmount: true,
      priceUnit: true,
      isNegotiable: true,
      publicAddress: true,
      area: true,
      bedrooms: true,
      bathrooms: true,
      floors: true,
      frontage: true,
      direction: true,
      legalStatus: true,
      projectName: true,
      highlights: true,
      legalNote: true,
      photoUrls: true,
      mapLatitude: true,
      mapLongitude: true,
      category: { select: { slug: true, name: true, group: true } },
      location: {
        select: {
          ...LOCATION_FIELDS,
          parent: {
            select: { ...LOCATION_FIELDS, parent: { select: LOCATION_FIELDS } },
          },
        },
      },
    },
  },
} satisfies Prisma.ListingSelect;

type PublicRow = Prisma.ListingGetPayload<{ select: typeof PUBLIC_SELECT }>;
type LocationNode = {
  level: LocationLevel;
  slug: string;
  name: string;
  parent?: LocationNode | null;
};

const ORDER_BY: Record<
  PublicListingSort,
  Prisma.ListingOrderByWithRelationInput[]
> = {
  newest: [{ publishedAt: 'desc' }],
  price_asc: [
    {
      currentApprovedRevision: { priceAmount: { sort: 'asc', nulls: 'last' } },
    },
  ],
  price_desc: [
    {
      currentApprovedRevision: { priceAmount: { sort: 'desc', nulls: 'last' } },
    },
  ],
  area_desc: [{ currentApprovedRevision: { area: 'desc' } }],
};

function locationChain(
  node: LocationNode | null | undefined,
): PublicListingRecord['locations'] {
  const chain: PublicListingRecord['locations'] = [];
  for (let current = node; current; current = current.parent) {
    chain.unshift({
      level: current.level,
      slug: current.slug,
      name: current.name,
    });
  }
  return chain;
}

function toRecord(row: PublicRow): PublicListingRecord | null {
  const revision = row.currentApprovedRevision;
  // Revision đã duyệt luôn đủ dữ liệu (check constraint); kiểm tra lại để kiểu dữ liệu chặt chẽ.
  if (
    !row.slug ||
    !row.publishedAt ||
    !revision?.title ||
    !revision.description ||
    !revision.publicAddress ||
    !revision.area ||
    !revision.legalStatus
  ) {
    return null;
  }
  return {
    slug: row.slug,
    transactionType: row.transactionType,
    publishedAt: row.publishedAt,
    title: revision.title,
    description: revision.description,
    priceAmount:
      revision.priceAmount === null ? null : Number(revision.priceAmount),
    priceUnit: revision.priceUnit ?? 'TOTAL',
    isNegotiable: revision.isNegotiable,
    publicAddress: revision.publicAddress,
    area: Number(revision.area.toString()),
    bedrooms: revision.bedrooms,
    bathrooms: revision.bathrooms,
    floors: revision.floors,
    frontage:
      revision.frontage === null ? null : Number(revision.frontage.toString()),
    direction: revision.direction,
    legalStatus: revision.legalStatus,
    category: revision.category,
    code: row.code,
    badge: row.badge,
    isVerified: row.isVerified,
    projectName: revision.projectName,
    highlights: revision.highlights,
    legalNote: revision.legalNote,
    photoUrls: revision.photoUrls,
    map:
      revision.mapLatitude === null || revision.mapLongitude === null
        ? null
        : {
            lat: Number(revision.mapLatitude.toString()),
            lng: Number(revision.mapLongitude.toString()),
          },
    advisor: row.advisor,
    locations: locationChain(revision.location),
  };
}

/** Điều kiện của danh sách tin công khai. Export để test. */
export function buildWhere(
  filter: PublicListingFilter,
): Prisma.ListingWhereInput {
  const revision: Prisma.ListingRevisionWhereInput = {
    ...(filter.categorySlug || filter.categoryGroup
      ? {
          category: {
            ...(filter.categorySlug ? { slug: filter.categorySlug } : {}),
            ...(filter.categoryGroup ? { group: filter.categoryGroup } : {}),
          },
        }
      : {}),
    ...(filter.locationId
      ? {
          OR: [
            { locationId: filter.locationId },
            { location: { parentId: filter.locationId } },
            { location: { parent: { parentId: filter.locationId } } },
          ],
        }
      : {}),
    ...(filter.minPrice !== undefined || filter.maxPrice !== undefined
      ? {
          priceAmount: {
            ...(filter.minPrice !== undefined
              ? { gte: BigInt(filter.minPrice) }
              : {}),
            ...(filter.maxPrice !== undefined
              ? { lte: BigInt(filter.maxPrice) }
              : {}),
          },
        }
      : {}),
    ...(filter.minArea !== undefined || filter.maxArea !== undefined
      ? {
          area: {
            ...(filter.minArea !== undefined ? { gte: filter.minArea } : {}),
            ...(filter.maxArea !== undefined ? { lte: filter.maxArea } : {}),
          },
        }
      : {}),
  };
  return {
    status: 'PUBLISHED',
    AND: [notExpiredWhere()],
    // Tin thuộc bộ sưu tập riêng (ví dụ "Độc quyền Asteria") hoặc trang quận chỉ hiện ở nơi đó.
    showcase: { is: null },
    districtPlacement: { is: null },
    ...(filter.transactionType
      ? { transactionType: filter.transactionType }
      : {}),
    currentApprovedRevision: { is: revision },
  };
}

@Injectable()
export class PrismaPublicListingsQuery extends PublicListingsQuery {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    super();
  }

  async list(filter: PublicListingFilter): Promise<Page<PublicListingRecord>> {
    const where = buildWhere(filter);
    const [totalItems, rows] = await Promise.all([
      this.prisma.listing.count({ where }),
      this.prisma.listing.findMany({
        // Một câu SQL (JOIN/JSON) thay vì 7 lượt đi về tuần tự cho advisor, revision, category và 3 tầng địa điểm.
        relationLoadStrategy: 'join',
        where,
        select: PUBLIC_SELECT,
        orderBy: [...ORDER_BY[filter.sort], { id: 'asc' }],
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
      }),
    ]);
    const items = rows.flatMap((row) => {
      const record = toRecord(row);
      return record ? [record] : [];
    });
    return toPage(items, totalItems, filter.page, filter.pageSize);
  }

  async findBySlug(slug: string): Promise<PublicListingRecord | null> {
    const row = await this.prisma.listing.findFirst({
      relationLoadStrategy: 'join',
      where: {
        slug,
        status: 'PUBLISHED',
        currentApprovedRevisionId: { not: null },
        ...notExpiredWhere(),
      },
      select: PUBLIC_SELECT,
    });
    return row ? toRecord(row) : null;
  }
}
