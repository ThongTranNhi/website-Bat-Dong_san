import {
  type ShowcaseRecord,
  ShowcasesQuery,
} from '../../src/modules/real-estate/showcases/showcases.query.js';

export interface StoredShowcase extends ShowcaseRecord {
  collection: string;
  /** Showcase đang bật và tin đang PUBLISHED. */
  isVisible: boolean;
}

/** Bản in-memory của ShowcasesQuery cho test; không mở kết nối database. */
export class InMemoryShowcasesQuery extends ShowcasesQuery {
  readonly items = new Map<string, StoredShowcase>();

  seed(
    overrides: Partial<StoredShowcase> & { slug: string; sortOrder: number },
  ): StoredShowcase {
    const item: StoredShowcase = {
      collection: 'doc-quyen-asteria',
      isVisible: true,
      transactionType: 'SALE',
      title: `Tin ${overrides.slug}`,
      address: 'Thảo Điền, TP. Thủ Đức',
      description: 'Đoạn một.\n\nĐoạn hai.',
      priceAmount: 92_000_000_000,
      priceUnit: 'TOTAL',
      legalNote: 'Sổ hồng sở hữu lâu dài',
      photoUrls: ['assets/hero-villa.png'],
      advisor: null,
      developerName: 'Asteria Partner',
      priceText: '92 tỷ',
      pricePerSqmText: '~219 tr/m²',
      salesStatus: 'Độc quyền ký gửi Asteria',
      promo: 'Thương lượng chính chủ',
      policy: 'Hỗ trợ thủ tục pháp lý trọn gói',
      areaText: '420 m²',
      roomsText: '5 PN',
      viewText: 'View sông',
      doorText: 'Đông Nam',
      furnishText: 'Hoàn thiện cao cấp',
      floorText: 'Tầng cao',
      feeText: '18.000 đ/m²/tháng',
      amenities: ['Hồ bơi'],
      floorplanUrl: null,
      cardImageUrl: 'assets/villa-2.jpg',
      cardBadges: [],
      cardPhotoCount: null,
      cardSpecs: [],
      ...overrides,
    };
    this.items.set(item.slug, item);
    return item;
  }

  async listCollection(collection: string): Promise<ShowcaseRecord[]> {
    return [...this.items.values()]
      .filter((item) => item.collection === collection && item.isVisible)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(({ collection: _c, isVisible: _v, ...record }) =>
        structuredClone(record),
      );
  }
}
