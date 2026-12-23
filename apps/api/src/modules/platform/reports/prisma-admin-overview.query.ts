import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import { type AdminOverview, AdminOverviewQuery, dayRange, rangeStart } from './admin-overview.query.js';

interface DailyRow {
  kind: 'listings' | 'leads' | 'members';
  day: string;
  total: bigint;
}

@Injectable()
export class PrismaAdminOverviewQuery extends AdminOverviewQuery {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    super();
  }

  async overview(now: Date, days: number): Promise<AdminOverview> {
    const since = rangeStart(now, days);
    const memberWhere = { deletedAt: null, roles: { some: { role: { code: 'MEMBER' } } } };
    const [listings, pendingModeration, members, leads, dailyRows] = await this.prisma.$transaction([
      this.prisma.listing.groupBy({ by: ['status'], _count: { _all: true }, orderBy: { status: 'asc' } }),
      this.prisma.listingRevision.count({ where: { status: 'SUBMITTED' } }),
      this.prisma.user.groupBy({ by: ['status'], where: memberWhere, _count: { _all: true }, orderBy: { status: 'asc' } }),
      this.prisma.lead.groupBy({ by: ['status'], _count: { _all: true }, orderBy: { status: 'asc' } }),
      this.prisma.$queryRaw<DailyRow[]>`
        SELECT 'listings' AS kind, to_char(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS day, count(*) AS total
          FROM listings WHERE created_at >= ${since} GROUP BY 2
        UNION ALL
        SELECT 'leads', to_char(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD'), count(*)
          FROM leads WHERE created_at >= ${since} GROUP BY 2
        UNION ALL
        SELECT 'members', to_char(u.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD'), count(*)
          FROM users u
         WHERE u.created_at >= ${since} AND u.deleted_at IS NULL
           AND EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id AND r.code = 'MEMBER')
         GROUP BY 2`,
    ]);
    const tally = (rows: { status: string; _count: { _all: number } | true | undefined }[]) =>
      Object.fromEntries(rows.map((row) => [row.status, typeof row._count === 'object' ? row._count._all : 0]));
    const byDay = new Map(dailyRows.map((row) => [`${row.kind}:${row.day}`, Number(row.total)]));
    return {
      generatedAt: now.toISOString(),
      listingsByStatus: tally(listings),
      pendingModeration,
      membersByStatus: tally(members),
      leadsByStatus: tally(leads),
      daily: dayRange(now, days).map((date) => ({
        date,
        listings: byDay.get(`listings:${date}`) ?? 0,
        leads: byDay.get(`leads:${date}`) ?? 0,
        members: byDay.get(`members:${date}`) ?? 0,
      })),
    };
  }
}
