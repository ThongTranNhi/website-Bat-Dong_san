import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import {
  PROJECT_BADGE_KINDS,
  type ProjectBadge,
  type ProjectRecord,
  ProjectsQuery,
} from './projects.query.js';

const PROJECT_SELECT = {
  slug: true,
  title: true,
  developerName: true,
  address: true,
  exactAddress: true,
  mapQuery: true,
  priceText: true,
  priceFromAmount: true,
  pricePerSqmText: true,
  salesStatus: true,
  promo: true,
  policy: true,
  areaText: true,
  roomsText: true,
  viewText: true,
  doorText: true,
  legalText: true,
  furnishText: true,
  floorText: true,
  feeText: true,
  descriptionParagraphs: true,
  amenities: true,
  floorplanUrl: true,
  photoUrls: true,
  cardImageUrl: true,
  cardBadges: true,
  cardPhotoCount: true,
  cardSpecs: true,
  homepageOrder: true,
  advisor: {
    select: {
      name: true,
      phone: true,
      title: true,
      avatarUrl: true,
      isActive: true,
    },
  },
} satisfies Prisma.ProjectSelect;

type ProjectRow = Prisma.ProjectGetPayload<{ select: typeof PROJECT_SELECT }>;

/** Chỉ nhận nhãn đúng dạng { kind, label }; dữ liệu JSON lạ bị bỏ qua thay vì trả ra API. */
export function parseBadges(value: unknown): ProjectBadge[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((badge: unknown) => {
    if (typeof badge !== 'object' || badge === null) return [];
    const { kind, label } = badge as Record<string, unknown>;
    return typeof label === 'string' &&
      PROJECT_BADGE_KINDS.includes(kind as ProjectBadge['kind'])
      ? [{ kind: kind as ProjectBadge['kind'], label }]
      : [];
  });
}

function toRecord(row: ProjectRow): ProjectRecord {
  const { advisor, cardBadges, priceFromAmount, ...rest } = row;
  return {
    ...rest,
    priceFromAmount: Number(priceFromAmount),
    cardBadges: parseBadges(cardBadges),
    advisor:
      advisor && advisor.isActive
        ? {
            name: advisor.name,
            phone: advisor.phone,
            title: advisor.title,
            avatarUrl: advisor.avatarUrl,
          }
        : null,
  };
}

@Injectable()
export class PrismaProjectsQuery extends ProjectsQuery {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    super();
  }

  async listActive(): Promise<ProjectRecord[]> {
    const rows = await this.prisma.project.findMany({
      relationLoadStrategy: 'join',
      where: { isActive: true },
      select: PROJECT_SELECT,
      orderBy: [
        { homepageOrder: { sort: 'asc', nulls: 'last' } },
        { slug: 'asc' },
      ],
    });
    return rows.map(toRecord);
  }

  async findActiveBySlug(slug: string): Promise<ProjectRecord | null> {
    const row = await this.prisma.project.findFirst({
      relationLoadStrategy: 'join',
      where: { slug, isActive: true },
      select: PROJECT_SELECT,
    });
    return row ? toRecord(row) : null;
  }
}
