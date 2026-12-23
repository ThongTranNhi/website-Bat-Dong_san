import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { type AuthContext, Clock, CurrentAuth, Public, PublicFormRateLimit, RequirePermissions } from '../../identity/index.js';
import { AuditTrail } from '../audit-logs/audit-trail.js';
import { type Page, pageFields, toPage } from '../shared/pagination.js';
import { PlatformError } from '../shared/platform-error.js';
import { ABUSE_REASONS, ABUSE_STATUSES, AbuseReportsRepository, type AbuseReportView } from './abuse-reports.repository.js';

const DUPLICATE_WINDOW_MS = 10 * 60_000;
const slugSchema = z.string().max(160).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const reportSchema = z.strictObject({
  reason: z.enum(ABUSE_REASONS),
  detail: z.string().trim().max(1000).optional(),
  /** Honeypot: người thật để trống. */
  website: z.string().max(200).optional(),
});
const listSchema = z.strictObject({ status: z.enum(ABUSE_STATUSES).optional(), ...pageFields });
const resolveSchema = z.strictObject({ status: z.enum(['RESOLVED', 'DISMISSED']), note: z.string().trim().max(1000).optional() });

const ACCEPTED = { message: 'Cảm ơn bạn đã báo cáo. Doanh nghiệp sẽ kiểm tra tin đăng này.' };

/** Khách báo cáo tin vi phạm. Phản hồi luôn giống nhau (không tiết lộ đã có báo cáo trùng). */
@ApiTags('listings')
@Controller('listings/:slug/reports')
export class PublicAbuseReportsController {
  constructor(
    @Inject(AbuseReportsRepository) private readonly reports: AbuseReportsRepository,
    @Inject(Clock) private readonly clock: Clock,
  ) {}

  @Public()
  @PublicFormRateLimit()
  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Báo cáo tin đăng vi phạm (không cần đăng nhập, giới hạn tần suất theo IP)' })
  async report(
    @Param('slug', { schema: slugSchema }) slug: string,
    @Body({ schema: reportSchema }) body: z.infer<typeof reportSchema>,
  ): Promise<typeof ACCEPTED> {
    if (body.website?.trim()) return ACCEPTED;
    const listingId = await this.reports.findPublishedListingId(slug);
    if (!listingId) throw new PlatformError('LISTING_NOT_REPORTABLE');
    const since = new Date(this.clock.now().getTime() - DUPLICATE_WINDOW_MS);
    if (!(await this.reports.hasRecentOpen(listingId, body.reason, since))) {
      await this.reports.create({ listingId, reason: body.reason, detail: body.detail || null, reporterId: null });
    }
    return ACCEPTED;
  }
}

@ApiTags('admin')
@ApiBearerAuth()
@RequirePermissions('platform.abuse_reports.manage')
@Controller('admin/abuse-reports')
export class AdminAbuseReportsController {
  constructor(
    @Inject(AbuseReportsRepository) private readonly reports: AbuseReportsRepository,
    @Inject(AuditTrail) private readonly audit: AuditTrail,
    @Inject(Clock) private readonly clock: Clock,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Báo cáo vi phạm (lọc trạng thái), mới nhất trước, kèm số đang mở' })
  async list(@Query({ schema: listSchema }) query: z.infer<typeof listSchema>): Promise<Page<AbuseReportView> & { open: number }> {
    const [{ items, total }, open] = await Promise.all([this.reports.list(query), this.reports.countOpen()]);
    return { ...toPage(items, total, query.page, query.pageSize), open };
  }

  @Post(':id/resolve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đóng báo cáo: đã xử lý (RESOLVED) hoặc không vi phạm (DISMISSED)' })
  async resolve(
    @CurrentAuth() auth: AuthContext,
    @Param('id', { schema: z.uuid() }) id: string,
    @Body({ schema: resolveSchema }) body: z.infer<typeof resolveSchema>,
  ): Promise<{ id: string; status: string }> {
    const listingId = await this.reports.findListingId(id);
    if (!listingId) throw new PlatformError('NOT_FOUND');
    const ok = await this.reports.resolve(id, { status: body.status, note: body.note || null, handledById: auth.user.id, at: this.clock.now() });
    if (!ok) throw new PlatformError('ABUSE_REPORT_ALREADY_HANDLED');
    await this.audit.record({ actorId: auth.user.id, action: `ABUSE_REPORT_${body.status}`, targetType: 'ABUSE_REPORT', targetId: id, metadata: { listingId } });
    return { id, status: body.status };
  }
}
