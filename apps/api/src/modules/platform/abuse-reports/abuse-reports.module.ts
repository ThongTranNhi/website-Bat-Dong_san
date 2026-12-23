import { Module } from '@nestjs/common';
import { IdentityModule } from '../../identity/index.js';
import { AdminAbuseReportsController, PublicAbuseReportsController } from './abuse-reports.controller.js';
import { AbuseReportsRepository } from './abuse-reports.repository.js';
import { PrismaAbuseReportsRepository } from './prisma-abuse-reports.repository.js';

@Module({
  imports: [IdentityModule],
  controllers: [PublicAbuseReportsController, AdminAbuseReportsController],
  providers: [{ provide: AbuseReportsRepository, useClass: PrismaAbuseReportsRepository }],
})
export class AbuseReportsModule {}
