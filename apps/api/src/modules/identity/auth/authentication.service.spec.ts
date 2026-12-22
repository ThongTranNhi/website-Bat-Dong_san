import { JwtService } from '@nestjs/jwt';
import {
  CLIENT,
  createIdentityServices,
  PASSWORD,
  registerVerifiedMember,
} from '../../../../test/support/identity-services.js';
import { AccessTokenService } from '../shared/access-token.service.js';
import { AuthError } from '../shared/auth-error.js';
import { AuthenticationService } from './authentication.service.js';

async function expectAuthError(promise: Promise<unknown>, code: string) {
  const error = await promise.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(AuthError);
  expect((error as AuthError).code).toBe(code);
}

async function setup() {
  const services = createIdentityServices();
  await registerVerifiedMember(services);
  const login = await services.login.login({ identifier: 'member@example.test', password: PASSWORD }, CLIENT);
  const authentication = new AuthenticationService(services.accessTokens, services.sessions, services.users, services.clock);
  return { services, login, authentication };
}

describe('AuthenticationService', () => {
  it('trả user và session cho access token hợp lệ', async () => {
    const { login, authentication } = await setup();
    const context = await authentication.authenticate(login.accessToken);
    expect(context.sessionId).toBe(login.sessionId);
    expect(context.user).toMatchObject({ normalizedEmail: 'member@example.test', roles: ['MEMBER'] });
  });

  it('từ chối khi session đã bị thu hồi (logout có hiệu lực ngay, không chờ JWT hết hạn)', async () => {
    const { services, login, authentication } = await setup();
    await services.sessionService.logout(login.refreshToken, CLIENT);
    await expectAuthError(authentication.authenticate(login.accessToken), 'AUTH_SESSION_REVOKED');
  });

  it('từ chối khi user bị khóa sau khi đăng nhập', async () => {
    const { services, login, authentication } = await setup();
    const user = await services.users.findByNormalizedEmail('member@example.test');
    services.store.setStatus(user!.id, 'DISABLED');
    await expectAuthError(authentication.authenticate(login.accessToken), 'AUTH_ACCOUNT_DISABLED');
  });

  it('từ chối token có sid không thuộc về sub', async () => {
    const { services, authentication } = await setup();
    await registerVerifiedMember(services, 'other@example.test');
    const other = await services.login.login({ identifier: 'other@example.test', password: PASSWORD }, CLIENT);
    const member = await services.users.findByNormalizedEmail('member@example.test');

    const forged = await services.accessTokens.sign({ userId: member!.id, sessionId: other.sessionId, role: 'MEMBER' });
    await expectAuthError(authentication.authenticate(forged), 'AUTH_TOKEN_INVALID');
  });

  it('từ chối token sai issuer', async () => {
    const { services, login, authentication } = await setup();
    const foreignIssuer = new AccessTokenService(new JwtService(), { ...services.config.auth.jwt, issuer: 'evil' });
    const token = await foreignIssuer.sign({ userId: 'x', sessionId: login.sessionId, role: 'ADMIN' });
    await expectAuthError(authentication.authenticate(token), 'AUTH_TOKEN_INVALID');
  });
});
