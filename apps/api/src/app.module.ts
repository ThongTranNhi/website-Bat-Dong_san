import { type DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { APP_CONFIG } from './config/app-config.token.js';
import type { AppConfig } from './config/env.js';
import { DatabaseModule } from './database/database.module.js';
import { CrmModule } from './modules/crm/crm.module.js';
import { IdentityModule } from './modules/identity/identity.module.js';
import { HealthModule } from './modules/platform/health/health.module.js';
import { ContentModule } from './modules/content/content.module.js';
import { AbuseReportsModule } from './modules/platform/abuse-reports/abuse-reports.module.js';
import { PlatformCoreModule } from './modules/platform/platform-core.module.js';
import { ReportsModule } from './modules/platform/reports/reports.module.js';
import { RealEstateModule } from './modules/real-estate/real-estate.module.js';

// Module gốc: các bounded context trong src/modules/* (identity, real-estate,
// crm, brokerage, organization, content, platform) sẽ được import tại đây.
@Module({})
export class AppModule {
  /** Nhận cấu hình đã kiểm tra từ `main.ts` (hoặc từ test), không tự đọc process.env. */
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      global: true,
      imports: [DatabaseModule, HealthModule, PlatformCoreModule, IdentityModule, RealEstateModule, CrmModule, ReportsModule, ContentModule, AbuseReportsModule],
      providers: [
        { provide: APP_CONFIG, useValue: config },
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
      ],
      exports: [APP_CONFIG],
    };
  }
}
