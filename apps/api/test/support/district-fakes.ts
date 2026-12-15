import {
  type DistrictListingRecord,
  DistrictListingsQuery,
  type DistrictPageSlug,
} from '../../src/modules/real-estate/district-pages/district-listings.query.js';

export interface StoredDistrictListing extends DistrictListingRecord {
  districtSlug: DistrictPageSlug;
  /** Xếp đặt đang bật và tin đang PUBLISHED. */
  isVisible: boolean;
}

/** Bản in-memory của DistrictListingsQuery cho test; không mở kết nối database. */
export class InMemoryDistrictListingsQuery extends DistrictListingsQuery {
  readonly items = new Map<string, StoredDistrictListing>();

  seed(
    overrides: Partial<StoredDistrictListing> & {
      slug: string;
      sortOrder: number;
    },
  ): StoredDistrictListing {
    const item: StoredDistrictListing = {
      districtSlug: 'thao-dien',
      isVisible: true,
      code: 'AST-1000',
      isVerified: true,
      title: `Tin ${overrides.slug}`,
      projectName: 'Masteri Thảo Điền',
      address: '159 Xa Lộ Hà Nội, Thảo Điền',
      priceAmount: 6_500_000_000,
      priceUnit: 'TOTAL',
      bedrooms: 2,
      bathrooms: 2,
      area: 75,
      photoUrls: ['assets/hero-villa.png'],
      map: { lat: 10.8015, lng: 106.7388 },
      typeLabel: 'Căn hộ',
      has3dTour: false,
      isFeatured: false,
      ...overrides,
    };
    this.items.set(item.slug, item);
    return item;
  }

  async listByDistrict(
    district: DistrictPageSlug,
  ): Promise<DistrictListingRecord[]> {
    return [...this.items.values()]
      .filter((item) => item.districtSlug === district && item.isVisible)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(({ districtSlug: _d, isVisible: _v, ...record }) =>
        structuredClone(record),
      );
  }
}
