import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import {
  type ArticleDetail,
  type ArticleFilter,
  type ArticleInput,
  ArticlesRepository,
  type ArticleStatus,
  type ArticleSummary,
} from './articles.repository.js';

const INCLUDE = { author: { select: { id: true, profile: { select: { displayName: true } } } } } satisfies Prisma.ArticleInclude;
type Row = Prisma.ArticleGetPayload<{ include: typeof INCLUDE }>;

const isUniqueViolation = (error: unknown) =>
  typeof error === 'object' && error !== null && 'code' in error && (error as { code: unknown }).code === 'P2002';

function summary(row: Row): ArticleSummary {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    category: row.category,
    coverUrl: row.coverUrl,
    status: row.status,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
    author: { id: row.author.id, displayName: row.author.profile?.displayName ?? null },
  };
}

const detail = (row: Row): ArticleDetail => ({ ...summary(row), body: row.body, createdAt: row.createdAt.toISOString() });

@Injectable()
export class PrismaArticlesRepository extends ArticlesRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    super();
  }

  async list(filter: ArticleFilter) {
    const q = filter.q?.trim();
    const where: Prisma.ArticleWhereInput = {
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.category ? { category: filter.category } : {}),
      ...(q ? { OR: [{ title: { contains: q, mode: 'insensitive' } }, { slug: { contains: q.toLowerCase() } }] } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.article.findMany({
        where,
        include: INCLUDE,
        orderBy: [{ publishedAt: { sort: 'desc', nulls: 'first' } }, { updatedAt: 'desc' }, { id: 'asc' }],
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
      }),
      this.prisma.article.count({ where }),
    ]);
    return { items: rows.map(summary), total };
  }

  async findById(id: string) {
    const row = await this.prisma.article.findUnique({ where: { id }, include: INCLUDE });
    return row ? detail(row) : null;
  }

  async findPublishedBySlug(slug: string) {
    const row = await this.prisma.article.findFirst({ where: { slug, status: 'PUBLISHED' }, include: INCLUDE });
    return row ? detail(row) : null;
  }

  async create(input: ArticleInput & { authorId: string }) {
    try {
      return await this.prisma.article.create({ data: input, select: { id: true } });
    } catch (error) {
      if (isUniqueViolation(error)) return null;
      throw error;
    }
  }

  async update(id: string, changes: Partial<ArticleInput>) {
    try {
      const { count } = await this.prisma.article.updateMany({ where: { id }, data: changes });
      return count === 1;
    } catch (error) {
      if (isUniqueViolation(error)) return 'conflict' as const;
      throw error;
    }
  }

  async setStatus(id: string, status: ArticleStatus, publishedAt: Date | null) {
    const { count } = await this.prisma.article.updateMany({ where: { id }, data: { status, publishedAt } });
    return count === 1;
  }
}
