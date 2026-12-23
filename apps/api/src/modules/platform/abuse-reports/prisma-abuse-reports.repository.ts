import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import { type AbuseReason, AbuseReportsRepository, type AbuseReportView, type AbuseStatus } from './abuse-reports.repository.js';

const PERSON = { select: { id: true, profile: { select: { displayName: true } } } } as const;
const INCLUDE = {
  listing: { select: { id: true, slug: true, code: true, status: true, revisions: { orderBy: { revisionNumber: 'desc' }, take: 1, select: { title: true } } } },
  reporter: PERSON,
  handledBy: PERSON,
} satisfies Prisma.AbuseReportInclude;

const person = (row: { id: string; profile: { displayName: string } | null } | null) =>
  row ? { id: row.id, displayName: row.profile?.displayName ?? null } : null;

@Injectable()
export class PrismaAbuseReportsRepository extends AbuseReportsRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    super();
  }

  async findPublishedListingId(slug: string) {
    const row = await this.prisma.listing.findFirst({ where: { slug, status: 'PUBLISHED' }, select: { id: true } });
    return row?.id ?? null;
  }

  async hasRecentOpen(listingId: string, reason: AbuseReason, since: Date) {
    return (await this.prisma.abuseReport.count({ where: { listingId, reason, status: 'OPEN', createdAt: { gte: since } } })) > 0;
  }

  async create(input: { listingId: string; reason: AbuseReason; detail: string | null; reporterId: string | null }) {
    return this.prisma.abuseReport.create({ data: input, select: { id: true } });
  }

  async list(filter: { status?: AbuseStatus; page: number; pageSize: number }) {
    const where = filter.status ? { status: filter.status } : {};
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.abuseReport.findMany({
        where,
        include: INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
      }),
      this.prisma.abuseReport.count({ where }),
    ]);
    return {
      total,
      items: rows.map(
        (row): AbuseReportView => ({
          id: row.id,
          listing: { id: row.listing.id, slug: row.listing.slug, code: row.listing.code, title: row.listing.revisions[0]?.title ?? null, status: row.listing.status },
          reason: row.reason,
          detail: row.detail,
          reporter: person(row.reporter),
          status: row.status,
          resolutionNote: row.resolutionNote,
          handledBy: person(row.handledBy),
          handledAt: row.handledAt?.toISOString() ?? null,
          createdAt: row.createdAt.toISOString(),
        }),
      ),
    };
  }

  async countOpen() {
    return this.prisma.abuseReport.count({ where: { status: 'OPEN' } });
  }

  async resolve(id: string, input: { status: Exclude<AbuseStatus, 'OPEN'>; note: string | null; handledById: string; at: Date }) {
    const { count } = await this.prisma.abuseReport.updateMany({
      where: { id, status: 'OPEN' },
      data: { status: input.status, resolutionNote: input.note, handledById: input.handledById, handledAt: input.at },
    });
    return count === 1;
  }

  async findListingId(id: string) {
    return (await this.prisma.abuseReport.findUnique({ where: { id }, select: { listingId: true } }))?.listingId ?? null;
  }
}
