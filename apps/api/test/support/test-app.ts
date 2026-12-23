import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/common/http/configure-app.js';
import type { AppConfig } from '../../src/config/env.js';
import { RolesRepository } from '../../src/modules/identity/roles/roles.repository.js';
import { SessionsRepository } from '../../src/modules/identity/sessions/sessions.repository.js';
import { Clock } from '../../src/modules/identity/shared/clock.js';
import { EmailSender } from '../../src/modules/identity/shared/email-sender.js';
import { EmailDeliveriesRepository } from '../../src/modules/identity/email/email-deliveries.repository.js';
import { SmsSender } from '../../src/modules/identity/shared/sms-sender.js';
import { OtpChallengesRepository } from '../../src/modules/identity/otp/otp-challenges.repository.js';
import { SecurityAuditLog } from '../../src/modules/identity/shared/security-audit.js';
import { UsersRepository } from '../../src/modules/identity/users/users.repository.js';
import {
  EmailVerificationTokenRepository,
  PasswordResetTokenRepository,
} from '../../src/modules/identity/verification/one-time-token.repository.js';
import { DatabaseHealthIndicator } from '../../src/modules/platform/health/database-health.indicator.js';
import { CategoriesRepository } from '../../src/modules/real-estate/categories/categories.repository.js';
import { ListingsRepository } from '../../src/modules/real-estate/listings/listings.repository.js';
import { PublicListingsQuery } from '../../src/modules/real-estate/listings/public-listings.query.js';
import { LocationsRepository } from '../../src/modules/real-estate/locations/locations.repository.js';
import { ModerationRepository } from '../../src/modules/real-estate/moderation/moderation.repository.js';
import { Geocoder } from '../../src/modules/real-estate/geocoding/geocoder.js';
import { MediaRepository } from '../../src/modules/real-estate/media/media.repository.js';
import { MediaStorage } from '../../src/modules/real-estate/media/media-storage.js';
import { ProjectsQuery } from '../../src/modules/real-estate/projects/projects.query.js';
import { ShowcasesQuery } from '../../src/modules/real-estate/showcases/showcases.query.js';
import { DistrictListingsQuery } from '../../src/modules/real-estate/district-pages/district-listings.query.js';
import { LeadsRepository } from '../../src/modules/crm/leads/leads.repository.js';
import { createTestConfig } from '../test-config.js';
import { InMemoryCrmPipelineRepository, InMemoryLeadsRepository } from './crm-fakes.js';
import { createPlatformFakes } from './platform-fakes.js';
import { CrmPipelineRepository } from '../../src/modules/crm/pipeline/pipeline.repository.js';
import { AuditTrail } from '../../src/modules/platform/audit-logs/audit-trail.js';
import { Notifier } from '../../src/modules/platform/notifications/notifier.js';
import { ArticlesRepository } from '../../src/modules/content/articles/articles.repository.js';
import { AbuseReportsRepository } from '../../src/modules/platform/abuse-reports/abuse-reports.repository.js';
import { SettingsStore } from '../../src/modules/platform/settings/app-settings.js';
import { createIdentityFakes } from './identity-fakes.js';
import { InMemoryProjectsQuery } from './project-fakes.js';
import { createRealEstateFakes } from './real-estate-fakes.js';
import { AdminOverviewQuery } from '../../src/modules/platform/reports/admin-overview.query.js';
import { FakeAdminOverviewQuery } from './report-fakes.js';
import { AdminListingsQuery } from '../../src/modules/real-estate/listings/admin-listings.query.js';
import { InMemoryShowcasesQuery } from './showcase-fakes.js';
import { InMemoryDistrictListingsQuery } from './district-fakes.js';

export class FakeDatabaseHealth extends DatabaseHealthIndicator {
  healthy = true;
  async isHealthy(): Promise<boolean> {
    return this.healthy;
  }
}

/**
 * Dựng ứng dụng thật (cùng cấu hình HTTP như main.ts) nhưng thay mọi adapter database bằng bản
 * in-memory. Không có kết nối database nào được mở.
 */
export async function createTestApp(configOverrides: Partial<AppConfig> = {}) {
  const config = createTestConfig(configOverrides);
  const fakes = createIdentityFakes();
  const realEstate = createRealEstateFakes(() => fakes.clock.now());
  const adminOverview = new FakeAdminOverviewQuery();
  const databaseHealth = new FakeDatabaseHealth();
  const leads = new InMemoryLeadsRepository(fakes.clock);
  const crm = new InMemoryCrmPipelineRepository(leads, (userId) => fakes.store.users.get(userId)?.displayName ?? null);
  const platform = createPlatformFakes();
  const projects = new InMemoryProjectsQuery();
  const showcases = new InMemoryShowcasesQuery();
  const districtListings = new InMemoryDistrictListingsQuery();

  const moduleRef = await Test.createTestingModule({ imports: [AppModule.forRoot(config)] })
    .overrideProvider(DatabaseHealthIndicator)
    .useValue(databaseHealth)
    .overrideProvider(UsersRepository)
    .useValue(fakes.users)
    .overrideProvider(SessionsRepository)
    .useValue(fakes.sessions)
    .overrideProvider(EmailVerificationTokenRepository)
    .useValue(fakes.verificationTokens)
    .overrideProvider(PasswordResetTokenRepository)
    .useValue(fakes.resetTokens)
    .overrideProvider(RolesRepository)
    .useValue(fakes.roles)
    .overrideProvider(EmailSender)
    .useValue(fakes.email)
    .overrideProvider(EmailDeliveriesRepository)
    .useValue(fakes.emailDeliveries)
    .overrideProvider(SmsSender)
    .useValue(fakes.sms)
    .overrideProvider(OtpChallengesRepository)
    .useValue(fakes.otpChallenges)
    .overrideProvider(SecurityAuditLog)
    .useValue(fakes.audit)
    .overrideProvider(Clock)
    .useValue(fakes.clock)
    .overrideProvider(CategoriesRepository)
    .useValue(realEstate.categories)
    .overrideProvider(LocationsRepository)
    .useValue(realEstate.locations)
    .overrideProvider(ListingsRepository)
    .useValue(realEstate.listings)
    .overrideProvider(PublicListingsQuery)
    .useValue(realEstate.publicListings)
    .overrideProvider(ModerationRepository)
    .useValue(realEstate.moderation)
    .overrideProvider(AdminOverviewQuery)
    .useValue(adminOverview)
    .overrideProvider(AdminListingsQuery)
    .useValue(realEstate.adminListings)
    .overrideProvider(MediaRepository)
    .useValue(realEstate.media)
    .overrideProvider(MediaStorage)
    .useValue(realEstate.mediaStorage)
    .overrideProvider(Geocoder)
    .useValue(realEstate.geocoder)
    .overrideProvider(ProjectsQuery)
    .useValue(projects)
    .overrideProvider(ShowcasesQuery)
    .useValue(showcases)
    .overrideProvider(DistrictListingsQuery)
    .useValue(districtListings)
    .overrideProvider(LeadsRepository)
    .useValue(leads)
    .overrideProvider(CrmPipelineRepository)
    .useValue(crm)
    .overrideProvider(AuditTrail)
    .useValue(platform.audit)
    .overrideProvider(Notifier)
    .useValue(platform.notifier)
    .overrideProvider(SettingsStore)
    .useValue(platform.settings)
    .overrideProvider(ArticlesRepository)
    .useValue(platform.articles)
    .overrideProvider(AbuseReportsRepository)
    .useValue(platform.abuseReports)
    .compile();

  const app: INestApplication = moduleRef.createNestApplication({ logger: false });
  configureApp(app, config);
  await app.listen(0, '127.0.0.1');
  const baseUrl = (await app.getUrl()).replace('[::1]', '127.0.0.1');

  return { app, baseUrl, config, fakes, realEstate, adminOverview, leads, crm, platform, projects, showcases, districtListings, databaseHealth };
}

export type TestApp = Awaited<ReturnType<typeof createTestApp>>;

/** Lấy cookie refresh từ Set-Cookie (giá trị và toàn bộ thuộc tính). */
export function readRefreshCookie(response: Response, cookieName: string) {
  const header = response.headers.getSetCookie().find((cookie) => cookie.startsWith(`${cookieName}=`));
  if (!header) return null;
  const value = header.slice(cookieName.length + 1).split(';')[0];
  return { header, value };
}
