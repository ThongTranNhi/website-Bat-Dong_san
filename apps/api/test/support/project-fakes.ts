import {
  type ProjectRecord,
  ProjectsQuery,
} from '../../src/modules/real-estate/projects/projects.query.js';

export interface StoredProject extends ProjectRecord {
  isActive: boolean;
}

/** Bản in-memory của ProjectsQuery cho test; không mở kết nối database. */
export class InMemoryProjectsQuery extends ProjectsQuery {
  readonly projects = new Map<string, StoredProject>();

  seed(overrides: Partial<StoredProject> & { slug: string }): StoredProject {
    const project: StoredProject = {
      title: `Dự án ${overrides.slug}`,
      developerName: 'Asteria Partner',
      address: 'Thảo Điền, TP. Thủ Đức',
      exactAddress: 'Thảo Điền, TP. Thủ Đức, TP. Hồ Chí Minh',
      mapQuery: 'Thảo Điền, TP. Thủ Đức',
      priceText: 'Từ 5.2 tỷ',
      priceFromAmount: 5_200_000_000,
      pricePerSqmText: '~95 tr/m²',
      salesStatus: 'Đại lý F1 phân phối',
      promo: 'CK đến 9%',
      policy: 'Hỗ trợ thủ tục pháp lý trọn gói',
      areaText: '110 m²',
      roomsText: '3 Phòng ngủ · 2 WC',
      viewText: 'View sông',
      doorText: 'Đông Nam',
      legalText: 'Sổ hồng sở hữu lâu dài',
      furnishText: 'Bàn giao hoàn thiện',
      floorText: 'Tầng cao',
      feeText: '18.000 đ/m²/tháng',
      descriptionParagraphs: ['Đoạn mô tả.'],
      amenities: ['Hồ bơi'],
      advisor: null,
      floorplanUrl: null,
      photoUrls: [],
      cardImageUrl: null,
      cardBadges: [],
      cardPhotoCount: null,
      cardSpecs: [],
      homepageOrder: null,
      isActive: true,
      ...overrides,
    };
    this.projects.set(project.slug, project);
    return project;
  }

  private static view({
    isActive: _isActive,
    ...record
  }: StoredProject): ProjectRecord {
    return structuredClone(record);
  }

  async listActive(): Promise<ProjectRecord[]> {
    return [...this.projects.values()]
      .filter((project) => project.isActive)
      .sort(
        (a, b) =>
          (a.homepageOrder ?? Number.MAX_SAFE_INTEGER) -
            (b.homepageOrder ?? Number.MAX_SAFE_INTEGER) ||
          a.slug.localeCompare(b.slug),
      )
      .map((project) => InMemoryProjectsQuery.view(project));
  }

  async findActiveBySlug(slug: string): Promise<ProjectRecord | null> {
    const project = this.projects.get(slug);
    return project?.isActive ? InMemoryProjectsQuery.view(project) : null;
  }
}
