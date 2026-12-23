import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/index.js';
import { LeadsRepository } from './leads/leads.repository.js';
import { LeadsService } from './leads/leads.service.js';
import { PrismaLeadsRepository } from './leads/prisma-leads.repository.js';
import { PublicLeadsController } from './leads/public-leads.controller.js';
import { CrmPipelineController } from './pipeline/pipeline.controller.js';
import { CrmPipelineRepository } from './pipeline/pipeline.repository.js';
import { CrmPipelineService } from './pipeline/pipeline.service.js';
import { PrismaCrmPipelineRepository } from './pipeline/prisma-pipeline.repository.js';

/**
 * Bounded context CRM: Lead từ form công khai / nhập tay, phân công Sales, pipeline, lịch sử chăm sóc,
 * lịch hẹn xem nhà, ghi nhận giao dịch, thống kê. Audit, thông báo, cài đặt lấy từ PlatformCoreModule (global).
 */
@Module({
  imports: [IdentityModule],
  controllers: [PublicLeadsController, CrmPipelineController],
  providers: [
    { provide: LeadsRepository, useClass: PrismaLeadsRepository },
    LeadsService,
    { provide: CrmPipelineRepository, useClass: PrismaCrmPipelineRepository },
    CrmPipelineService,
  ],
})
export class CrmModule {}
