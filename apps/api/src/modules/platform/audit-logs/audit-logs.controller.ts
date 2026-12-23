import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { RequirePermissions } from '../../identity/index.js';
import { type Page, pageFields, toPage } from '../shared/pagination.js';
import { type AuditLogView, AuditTrail } from './audit-trail.js';

const querySchema = z.strictObject({
  action: z.string().trim().regex(/^[A-Z_]{3,60}$/).optional(),
  actorId: z.uuid().optional(),
  targetType: z.string().trim().regex(/^[A-Z_]{2,40}$/).optional(),
  targetId: z.string().trim().max(80).optional(),
  ...pageFields,
});

@ApiTags('admin')
@ApiBearerAuth()
@RequirePermissions('platform.audit_logs.read')
@Controller('admin/audit-logs')
export class AuditLogsController {
  constructor(@Inject(AuditTrail) private readonly audit: AuditTrail) {}

  @Get()
  @ApiOperation({ summary: 'Nhật ký kiểm toán thao tác quản trị / CRM, mới nhất trước' })
  async list(@Query({ schema: querySchema }) query: z.infer<typeof querySchema>): Promise<Page<AuditLogView>> {
    const { items, total } = await this.audit.list(query);
    return toPage(items, total, query.page, query.pageSize);
  }
}
