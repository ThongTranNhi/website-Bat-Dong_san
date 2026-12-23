import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import {
  type AdminListingFilter,
  type AdminListingItem,
  AdminListingsQuery,
} from './admin-listings.query.js';

const ROW_INCLUDE = {
  revisions: {
    orderBy: { revisionNumber: 'desc' },
    take: 1,
    select: {
      id: true,
      revisionNumber: true,
      status: true,
      title: true,
      priceAmount: true,
      priceUnit: true,
      area: true,
    },
  },
  member: { select: { id: true, profile: { select: { displayName: true } } } },
} satisfies Prisma.ListingInclude;

@Injectable()
export class PrismaAdminListingsQuery extends AdminListingsQuery {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    super();
  }

  async list(
    filter: AdminListingFilter,
  ): Promise<{ items: AdminListingItem[]; total: number }> {
    const q = filter.q?.trim();
    const where: Prisma.ListingWhereInput = {
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.transactionType
        ? { transactionType: filter.transactionType }
        : {}),
      ...(filter.memberId ? { memberId: filter.memberId } : {}),
      ...(q
        ? {
            OR: [
              { code: { contains: q, mode: 'insensitive' } },
              {
                revisions: {
                  some: { title: { contains: q, mode: 'insensitive' } },
                },
              },
            ],
          }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.listing.findMany({
        where,
        include: ROW_INCLUDE,
        orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
      }),
      this.prisma.listing.count({ where }),
    ]);
    return {
      items: rows.map((row): AdminListingItem => {
        const latest = row.revisions[0];
        return {
          id: row.id,
          code: row.code,
          status: row.status,
          transactionType: row.transactionType,
          slug: row.slug,
          title: latest?.title ?? null,
          priceAmount:
            latest?.priceAmount === null || latest?.priceAmount === undefined
              ? null
              : Number(latest.priceAmount),
          priceUnit: latest?.priceUnit ?? 'TOTAL',
          area:
            latest?.area === null || latest?.area === undefined
              ? null
              : Number(latest.area),
          member: {
            id: row.member.id,
            displayName: row.member.profile?.displayName ?? null,
          },
          revisionNumber: latest?.revisionNumber ?? 0,
          revisionStatus: latest?.status ?? 'DRAFT',
          pendingRevisionId:
            latest?.status === 'SUBMITTED' ? latest.id : null,
          submittedAt: row.submittedAt?.toISOString() ?? null,
          publishedAt: row.publishedAt?.toISOString() ?? null,
          expiresAt: row.expiresAt?.toISOString() ?? null,
          createdAt: row.createdAt.toISOString(),
          updatedAt: row.updatedAt.toISOString(),
        };
      }),
      total,
    };
  }
}
