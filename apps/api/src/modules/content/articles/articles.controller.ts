import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { type AuthContext, Clock, CurrentAuth, Public, RequirePermissions } from '../../identity/index.js';
import { AuditTrail } from '../../platform/index.js';
import { PlatformError } from '../../platform/shared/platform-error.js';
import { type Page, pageFields, toPage } from '../../platform/shared/pagination.js';
import { slugify } from '../../real-estate/listings/listing-slug.js';
import {
  ARTICLE_STATUSES,
  type ArticleDetail,
  ArticlesRepository,
  type ArticleSummary,
} from './articles.repository.js';

const slugSchema = z.string().trim().max(160).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
/** Ảnh bìa: https hoặc đường dẫn nội bộ của website; không nhận javascript:, data:, http:. */
const coverSchema = z.string().trim().max(500).regex(/^(https:\/\/|\/(?!\/))\S+$/);
const textFields = {
  title: z.string().trim().min(5).max(200),
  summary: z.string().trim().max(500).nullable().optional(),
  body: z.string().trim().min(20).max(50_000),
  category: z.string().trim().min(2).max(60),
  coverUrl: coverSchema.nullable().optional(),
};

const createSchema = z.strictObject({ ...textFields, slug: slugSchema.optional() });
const updateSchema = z
  .strictObject({
    title: textFields.title.optional(),
    summary: textFields.summary,
    body: textFields.body.optional(),
    category: textFields.category.optional(),
    coverUrl: textFields.coverUrl,
    slug: slugSchema.optional(),
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), { message: 'no changes' });
const adminListSchema = z.strictObject({
  q: z.string().trim().min(1).max(100).optional(),
  status: z.enum(ARTICLE_STATUSES).optional(),
  ...pageFields,
});
const publicListSchema = z.strictObject({ category: z.string().trim().max(60).optional(), ...pageFields });
const statusSchema = z.strictObject({ status: z.enum(ARTICLE_STATUSES) });

@ApiTags('content')
@Controller('content/articles')
export class PublicArticlesController {
  constructor(@Inject(ArticlesRepository) private readonly articles: ArticlesRepository) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Bài viết đã đăng, mới nhất trước (website giữ dữ liệu tĩnh dự phòng)' })
  async list(@Query({ schema: publicListSchema }) query: z.infer<typeof publicListSchema>): Promise<Page<Omit<ArticleSummary, 'status'>>> {
    const { items, total } = await this.articles.list({ ...query, status: 'PUBLISHED' });
    return toPage(items.map(({ status: _status, ...item }) => item), total, query.page, query.pageSize);
  }

  @Public()
  @Get(':slug')
  @ApiOperation({ summary: 'Một bài viết đã đăng theo slug' })
  async get(@Param('slug', { schema: slugSchema }) slug: string): Promise<ArticleDetail> {
    const article = await this.articles.findPublishedBySlug(slug);
    if (!article) throw new PlatformError('NOT_FOUND');
    return article;
  }
}

@ApiTags('admin')
@ApiBearerAuth()
@RequirePermissions('content.articles.manage')
@Controller('admin/articles')
export class AdminArticlesController {
  constructor(
    @Inject(ArticlesRepository) private readonly articles: ArticlesRepository,
    @Inject(AuditTrail) private readonly audit: AuditTrail,
    @Inject(Clock) private readonly clock: Clock,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Mọi bài viết (nháp, đã đăng, lưu trữ)' })
  async list(@Query({ schema: adminListSchema }) query: z.infer<typeof adminListSchema>): Promise<Page<ArticleSummary>> {
    const { items, total } = await this.articles.list(query);
    return toPage(items, total, query.page, query.pageSize);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết bài viết' })
  async get(@Param('id', { schema: z.uuid() }) id: string): Promise<ArticleDetail> {
    return this.require(id);
  }

  @Post()
  @ApiOperation({ summary: 'Tạo bài viết nháp (slug tự sinh từ tiêu đề nếu bỏ trống)' })
  async create(@CurrentAuth() auth: AuthContext, @Body({ schema: createSchema }) body: z.infer<typeof createSchema>): Promise<ArticleDetail> {
    const slug = body.slug ?? (slugify(body.title) || 'bai-viet');
    const created = await this.articles.create({
      slug,
      title: body.title,
      summary: body.summary ?? null,
      body: body.body,
      category: body.category,
      coverUrl: body.coverUrl ?? null,
      authorId: auth.user.id,
    });
    if (!created) throw new PlatformError('ARTICLE_SLUG_TAKEN');
    await this.audit.record({ actorId: auth.user.id, action: 'ARTICLE_CREATED', targetType: 'ARTICLE', targetId: created.id });
    return this.require(created.id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Sửa bài viết' })
  async update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', { schema: z.uuid() }) id: string,
    @Body({ schema: updateSchema }) body: z.infer<typeof updateSchema>,
  ): Promise<ArticleDetail> {
    const changes = Object.fromEntries(Object.entries(body).filter(([, value]) => value !== undefined));
    const result = await this.articles.update(id, changes);
    if (result === 'conflict') throw new PlatformError('ARTICLE_SLUG_TAKEN');
    if (!result) throw new PlatformError('NOT_FOUND');
    await this.audit.record({ actorId: auth.user.id, action: 'ARTICLE_UPDATED', targetType: 'ARTICLE', targetId: id });
    return this.require(id);
  }

  @Post(':id/status')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đăng / gỡ (lưu trữ) / đưa về nháp' })
  async setStatus(
    @CurrentAuth() auth: AuthContext,
    @Param('id', { schema: z.uuid() }) id: string,
    @Body({ schema: statusSchema }) body: z.infer<typeof statusSchema>,
  ): Promise<ArticleDetail> {
    const current = await this.require(id);
    const publishedAt = body.status === 'PUBLISHED' ? (current.publishedAt ? new Date(current.publishedAt) : this.clock.now()) : current.publishedAt ? new Date(current.publishedAt) : null;
    if (!(await this.articles.setStatus(id, body.status, publishedAt))) throw new PlatformError('NOT_FOUND');
    await this.audit.record({ actorId: auth.user.id, action: `ARTICLE_${body.status}`, targetType: 'ARTICLE', targetId: id });
    return this.require(id);
  }

  private async require(id: string): Promise<ArticleDetail> {
    const article = await this.articles.findById(id);
    if (!article) throw new PlatformError('NOT_FOUND');
    return article;
  }
}
