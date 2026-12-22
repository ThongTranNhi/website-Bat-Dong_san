import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { APP_CONFIG } from '../../config/app-config.token.js';
import type { AppConfig } from '../../config/env.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthGuard } from './auth/auth.guard.js';
import { AuthenticationService } from './auth/authentication.service.js';
import { EmailAuthController } from './auth/email-auth.controller.js';
import { EmailAuthService } from './auth/email-auth.service.js';
import { LoginService } from './auth/login.service.js';
import { PhoneAuthController } from './auth/phone-auth.controller.js';
import { PhoneAuthService } from './auth/phone-auth.service.js';
import { EmailDeliveriesRepository } from './email/email-deliveries.repository.js';
import { createEmailProvider, EmailProviderCheck } from './email/email-provider.js';
import { EmailQuota } from './email/email-quota.js';
import { PrismaEmailDeliveriesRepository } from './email/prisma-email-deliveries.repository.js';
import { QuotaGuardedEmailSender } from './email/quota-guarded-email-sender.js';
import { SecurityNotifier } from './email/security-notifier.js';
import { OtpChallengesRepository } from './otp/otp-challenges.repository.js';
import { OtpService } from './otp/otp.service.js';
import { PrismaOtpChallengesRepository } from './otp/prisma-otp-challenges.repository.js';
import { AccountController } from './profiles/account.controller.js';
import { AccountService } from './profiles/account.service.js';
import { AdminUsersController } from './users/admin-users.controller.js';
import { AdminUsersService } from './users/admin-users.service.js';
import { DemoVerificationGuard } from './auth/demo-verification.guard.js';
import { PermissionsGuard } from './auth/permissions.guard.js';
import { CREDENTIALS_THROTTLER, PUBLIC_FORM_THROTTLER, REFRESH_THROTTLER } from './auth/rate-limit.js';
import { RefreshCookie } from './auth/refresh-cookie.js';
import { RegistrationService } from './auth/registration.service.js';
import { RolesGuard } from './auth/roles.guard.js';
import { PrismaRolesRepository } from './roles/prisma-roles.repository.js';
import { RolesController } from './roles/roles.controller.js';
import { RolesRepository } from './roles/roles.repository.js';
import { PrismaSessionsRepository } from './sessions/prisma-sessions.repository.js';
import { SessionService } from './sessions/session.service.js';
import { SessionsController } from './sessions/sessions.controller.js';
import { SessionsRepository } from './sessions/sessions.repository.js';
import { AccessTokenService } from './shared/access-token.service.js';
import { Clock, SystemClock } from './shared/clock.js';
import { EmailSender } from './shared/email-sender.js';
import { Argon2PasswordHasher, PasswordHasher } from './shared/password-hasher.js';
import { LoggerSecurityAuditLog, SecurityAuditLog } from './shared/security-audit.js';
import { LoggingSmsSender, SmsSender, UnavailableSmsSender } from './shared/sms-sender.js';
import { PrismaUsersRepository } from './users/prisma-users.repository.js';
import { UserDirectory } from './users/user-directory.js';
import { UsersRepository } from './users/users.repository.js';
import { EmailVerificationService } from './verification/email-verification.service.js';
import {
  EmailVerificationTokenRepository,
  PasswordResetTokenRepository,
} from './verification/one-time-token.repository.js';
import { PasswordResetService } from './verification/password-reset.service.js';
import {
  PrismaEmailVerificationTokenRepository,
  PrismaPasswordResetTokenRepository,
} from './verification/prisma-one-time-token.repositories.js';

/**
 * Bounded context Identity: đăng ký, đăng nhập (email hoặc số điện thoại + mật khẩu; mã OTP qua email hoặc SMS), session, xác minh,
 * đặt lại mật khẩu, hồ sơ của tôi, RBAC.
 * Đăng ký AuthGuard và RolesGuard toàn cục: mọi route yêu cầu đăng nhập trừ khi có @Public().
 */
@Module({
  imports: [
    // Secret và tùy chọn ký được truyền tường minh trong AccessTokenService.
    JwtModule.register({}),
    ThrottlerModule.forRootAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => [
        { name: CREDENTIALS_THROTTLER, ...toThrottler(config.auth.rateLimits.credentials) },
        { name: REFRESH_THROTTLER, ...toThrottler(config.auth.rateLimits.refresh) },
        { name: PUBLIC_FORM_THROTTLER, ...toThrottler(config.auth.rateLimits.publicForm) },
      ],
    }),
  ],
  controllers: [AuthController, EmailAuthController, PhoneAuthController, SessionsController, AccountController, RolesController, AdminUsersController],
  providers: [
    // Thứ tự quan trọng: AuthGuard chạy trước RolesGuard và PermissionsGuard.
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    // Business Demo: chặn route @RequireDemoVerification() khi chưa hoàn thành xác minh minh họa (DEMO_MODE).
    { provide: APP_GUARD, useClass: DemoVerificationGuard },
    {
      provide: AccessTokenService,
      inject: [JwtService, APP_CONFIG],
      useFactory: (jwt: JwtService, config: AppConfig) => new AccessTokenService(jwt, config.auth.jwt),
    },
    { provide: PasswordHasher, useClass: Argon2PasswordHasher },
    { provide: Clock, useClass: SystemClock },
    { provide: EmailDeliveriesRepository, useClass: PrismaEmailDeliveriesRepository },
    EmailQuota,
    {
      // EMAIL_PROVIDER=resend gửi thật qua Resend; log chỉ ghi mã ra log (cấm ở production); none không gửi.
      // Mọi email đều đi qua lớp kiểm tra hạn mức ngày / tháng.
      provide: EmailSender,
      inject: [APP_CONFIG, EmailQuota],
      useFactory: (config: AppConfig, quota: EmailQuota) => new QuotaGuardedEmailSender(createEmailProvider(config), quota),
    },
    EmailProviderCheck,
    SecurityNotifier,
    {
      // SMS_PROVIDER=log chỉ ghi mã ra log (cấm ở production); 'none' từ chối gửi (fail closed).
      // Kiểm tra lại nodeEnv ở đây: dù cấu hình lọt qua bước validate, production không bao giờ ghi OTP ra log.
      provide: SmsSender,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) =>
        config.sms.provider === 'log' && config.nodeEnv !== 'production'
          ? new LoggingSmsSender()
          : new UnavailableSmsSender(),
    },
    { provide: OtpChallengesRepository, useClass: PrismaOtpChallengesRepository },
    { provide: SecurityAuditLog, useClass: LoggerSecurityAuditLog },
    { provide: UsersRepository, useClass: PrismaUsersRepository },
    { provide: SessionsRepository, useClass: PrismaSessionsRepository },
    { provide: EmailVerificationTokenRepository, useClass: PrismaEmailVerificationTokenRepository },
    { provide: PasswordResetTokenRepository, useClass: PrismaPasswordResetTokenRepository },
    { provide: RolesRepository, useClass: PrismaRolesRepository },
    AuthenticationService,
    RegistrationService,
    LoginService,
    SessionService,
    EmailVerificationService,
    PasswordResetService,
    OtpService,
    PhoneAuthService,
    EmailAuthService,
    AccountService,
    AdminUsersService,
    RefreshCookie,
    UserDirectory,
  ],
  // Clock và UserDirectory là API công khai cho module khác (xem identity/index.ts).
  exports: [Clock, UserDirectory],
})
export class IdentityModule {}

function toThrottler(limit: AppConfig['auth']['rateLimits']['credentials']) {
  return { ttl: limit.ttlMs, limit: limit.limit };
}
