import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { Clock, RequirePermissions } from '../../identity/index.js';
import { type AdminOverview, AdminOverviewQuery } from './admin-overview.query.js';

const overviewQuerySchema = z.strictObject({ days: z.coerce.number().int().min(7).max(90).default(14) });

@ApiTags('admin')
@ApiBearerAuth()
@RequirePermissions('identity.users.read')
@Controller('admin/overview')
export class AdminOverviewController {
  constructor(
    @Inject(AdminOverviewQuery) private readonly overview: AdminOverviewQuery,
    @Inject(Clock) private readonly clock: Clock,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Số liệu tổng quan: tin theo trạng thái, hàng chờ duyệt, thành viên, Lead, chuỗi theo ngày' })
  get(@Query({ schema: overviewQuerySchema }) query: z.infer<typeof overviewQuerySchema>): Promise<AdminOverview> {
    return this.overview.overview(this.clock.now(), query.days);
  }
}
