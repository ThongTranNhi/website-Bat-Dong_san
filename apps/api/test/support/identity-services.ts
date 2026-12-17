import { JwtService } from '@nestjs/jwt';
import { LoginService } from '../../src/modules/identity/auth/login.service.js';
import { RegistrationService } from '../../src/modules/identity/auth/registration.service.js';
import { PhoneAuthService } from '../../src/modules/identity/auth/phone-auth.service.js';
import { OtpService } from '../../src/modules/identity/otp/otp.service.js';
import { AccountService } from '../../src/modules/identity/profiles/account.service.js';
import { SessionService } from '../../src/modules/identity/sessions/session.service.js';
import { AccessTokenService } from '../../src/modules/identity/shared/access-token.service.js';
import { Argon2PasswordHasher } from '../../src/modules/identity/shared/password-hasher.js';
import { EmailVerificationService } from '../../src/modules/identity/verification/email-verification.service.js';
import { PasswordResetService } from '../../src/modules/identity/verification/password-reset.service.js';
import { createTestConfig } from '../test-config.js';
import { createIdentityFakes } from './identity-fakes.js';

/** Dựng toàn bộ service Identity trên các fake in-memory, không cần Nest hay database. */
export function createIdentityServices() {
  const fakes = createIdentityFakes();
  const config = createTestConfig();
  const hasher = new Argon2PasswordHasher();
  const accessTokens = new AccessTokenService(new JwtService(), config.auth.jwt);

  const sessions = new SessionService(fakes.sessions, fakes.users, accessTokens, fakes.audit, fakes.clock, config);
  const otp = new OtpService(fakes.otpChallenges, fakes.sms, fakes.clock, config);
  return {
    otp,
    phoneAuth: new PhoneAuthService(fakes.users, fakes.sessions, sessions, otp, hasher, fakes.audit, fakes.clock, config),
    account: new AccountService(fakes.users, fakes.sessions, otp, hasher, fakes.audit, fakes.clock),
    ...fakes,
    config,
    hasher,
    accessTokens,
    sessionService: sessions,
    registration: new RegistrationService(fakes.users, hasher, fakes.email, fakes.audit, fakes.clock, config),
    login: new LoginService(fakes.users, hasher, sessions, fakes.audit, fakes.clock),
    emailVerification: new EmailVerificationService(
      fakes.users,
      fakes.verificationTokens,
      fakes.email,
      fakes.audit,
      fakes.clock,
      config,
    ),
    passwordReset: new PasswordResetService(
      fakes.users,
      fakes.resetTokens,
      hasher,
      fakes.email,
      fakes.audit,
      fakes.clock,
      config,
    ),
  };
}

export type IdentityServices = ReturnType<typeof createIdentityServices>;

export const CLIENT = { userAgent: 'vitest', ipAddress: '127.0.0.1' };
export const PASSWORD = 'correct horse battery staple';

/** Đăng ký và xác minh email, trả email đã dùng. */
export async function registerVerifiedMember(services: IdentityServices, email = 'member@example.test') {
  await services.registration.register({ email, password: PASSWORD, displayName: 'Thành viên' });
  await services.emailVerification.verify(services.email.lastTokenFor('EMAIL_VERIFICATION', email.toLowerCase()));
  return email;
}

export const PHONE = '0912 345 678';
export const NORMALIZED_PHONE = '+84912345678';

/** Đăng ký bằng số điện thoại và xác minh OTP; trả token của phiên đầu tiên. */
export async function registerVerifiedPhoneMember(services: IdentityServices, phone = PHONE, normalized = NORMALIZED_PHONE) {
  await services.phoneAuth.register({ fullName: 'Nguyễn Văn A', phone, password: PASSWORD, email: null }, CLIENT);
  const tokens = await services.phoneAuth.verifyRegistration(phone, services.sms.lastCodeFor(normalized, 'REGISTER'), PASSWORD, CLIENT);
  const user = await services.users.findByNormalizedPhone(normalized);
  return { tokens, user: user! };
}
