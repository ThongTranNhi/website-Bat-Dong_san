import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import { notExpiredWhere } from '../shared/live-listing.js';
import {
  type DistrictListingRecord,
  DistrictListingsQuery,
  type DistrictPageSlug,
} from './district-listings.query.js';

/** Chỉ chọn cột công khai của tin: không có member, property, địa chỉ đầy đủ, tọa độ thật hay chủ nhà. */
const PLACEMENT_SELECT = {
  sortOrder: true,
  typeLabel: true,
  has3dTour: true,
  isFeatured: true,
  listing: {
    select: {
      slug: true,
      code: true,
      isVerified: true,
      currentApprovedRevision: {
        select: {
          title: true,
          projectName: true,
          publicAddress: true,
          priceAmount: true,
          priceUnit: true,
          bedrooms: true,
          bathrooms: true,
          area: true,
          photoUrls: true,
          mapLatitude: true,
          mapLongitude: true,
        },
      },
    },
  },
} satisfies Prisma.ListingDistrictPlacementSelect;

type PlacementRow = Prisma.ListingDistrictPlacementGetPayload<{
  select: typeof PLACEMENT_SELECT;
}>;

function toRecord(row: PlacementRow): DistrictListingRecord | null {
  const { listing, ...placement } = row;
  const revision = listing.currentApprovedRevision;
  // Revision đã duyệt luôn đủ dữ liệu (check constraint); kiểm tra lại để kiểu dữ liệu chặt chẽ.
  if (
    !listing.slug ||
    !revision?.title ||
    !revision.publicAddress ||
    !revision.area
  ) {
    return null;
  }
  return {
    slug: listing.slug,
    code: listing.code,
    isVerified: listing.isVerified,
    title: revision.title,
    projectName: revision.projectName,
    address: revision.publicAddress,
    priceAmount:
      revision.priceAmount === null ? null : Number(revision.priceAmount),
    priceUnit: revision.priceUnit ?? 'TOTAL',
    bedrooms: revision.bedrooms,
    bathrooms: revision.bathrooms,
    area: Number(revision.area.toString()),
    photoUrls: revision.photoUrls,
    map:
      revision.mapLatitude === null || revision.mapLongitude === null
        ? null
        : {
            lat: Number(revision.mapLatitude.toString()),
            lng: Number(revision.mapLongitude.toString()),
          },
    ...placement,
  };
}

@Injectable()
export class PrismaDistrictListingsQuery extends DistrictListingsQuery {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    super();
  }

  async listByDistrict(
    district: DistrictPageSlug,
  ): Promise<DistrictListingRecord[]> {
    const rows = await this.prisma.listingDistrictPlacement.findMany({
      // Một câu SQL cho tin + revision đã duyệt (Supabase ở xa: tránh mỗi tầng quan hệ một lượt đi về).
      relationLoadStrategy: 'join',
      where: {
        districtSlug: district,
        isActive: true,
        listing: {
          status: 'PUBLISHED',
          currentApprovedRevisionId: { not: null },
          ...notExpiredWhere(),
        },
      },
      select: PLACEMENT_SELECT,
      orderBy: [{ sortOrder: 'asc' }, { listingId: 'asc' }],
    });
    return rows.flatMap((row) => {
      const record = toRecord(row);
      return record ? [record] : [];
    });
  }
}
