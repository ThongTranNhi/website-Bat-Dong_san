import { Module } from '@nestjs/common';
import { IdentityModule } from '../../identity/index.js';
import { AdminOverviewController } from './admin-overview.controller.js';
import { AdminOverviewQuery } from './admin-overview.query.js';
import { PrismaAdminOverviewQuery } from './prisma-admin-overview.query.js';

/** Báo cáo chỉ đọc cho Admin Dashboard. */
@Module({
  imports: [IdentityModule],
  controllers: [AdminOverviewController],
  providers: [{ provide: AdminOverviewQuery, useClass: PrismaAdminOverviewQuery }],
})
export class ReportsModule {}
