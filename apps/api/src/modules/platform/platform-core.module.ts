import { Global, Module } from '@nestjs/common';
import { IdentityModule } from '../identity/index.js';
import { AuditLogsController } from './audit-logs/audit-logs.controller.js';
import { AuditTrail } from './audit-logs/audit-trail.js';
import { PrismaAuditTrail } from './audit-logs/prisma-audit-trail.js';
import { AdminNotificationsController, MyNotificationsController } from './notifications/notifications.controller.js';
import { Notifier } from './notifications/notifier.js';
import { PrismaNotifier } from './notifications/prisma-notifier.js';
import { AppSettings, SettingsStore } from './settings/app-settings.js';
import { PrismaSettingsStore } from './settings/prisma-settings.store.js';
import { AdminSettingsController, PublicSettingsController } from './settings/settings.controller.js';
import { SettingsService } from './settings/settings.service.js';
import { CspReportController } from './security/csp-report.controller.js';

/**
 * Dịch vụ nền tảng dùng chung: nhật ký kiểm toán (AuditTrail), thông báo trong ứng dụng (Notifier), cài đặt vận hành (AppSettings).
 * Global để Identity, CRM, Real Estate ghi audit / gửi thông báo mà không import vòng.
 */
@Global()
@Module({
  imports: [IdentityModule],
  controllers: [
    AuditLogsController,
    MyNotificationsController,
    AdminNotificationsController,
    PublicSettingsController,
    AdminSettingsController,
    CspReportController,
  ],
  providers: [
    { provide: AuditTrail, useClass: PrismaAuditTrail },
    { provide: Notifier, useClass: PrismaNotifier },
    { provide: SettingsStore, useClass: PrismaSettingsStore },
    SettingsService,
    { provide: AppSettings, useExisting: SettingsService },
  ],
  exports: [AuditTrail, Notifier, AppSettings],
})
export class PlatformCoreModule {}
