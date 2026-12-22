import {
  CLIENT,
  createIdentityServices,
  type IdentityServices,
  PASSWORD,
  registerVerifiedMember,
} from '../../../../test/support/identity-services.js';
import { AuthError } from '../shared/auth-error.js';
import { hashOpaqueToken } from '../shared/opaque-token.js';

async function expectAuthError(promise: Promise<unknown>, code: string) {
  const error = await promise.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(AuthError);
  expect((error as AuthError).code).toBe(code);
}

async function loginMember(services: IdentityServices, email = 'member@example.test') {
  await registerVerifiedMember(services, email);
  return services.login.login({ identifier: email, password: PASSWORD }, CLIENT);
}

describe('SessionService', () => {
  describe('refresh', () => {
    it('cấp access token và refresh token mới, token cũ bị vô hiệu ngay', async () => {
      const services = createIdentityServices();
      const first = await loginMember(services);

      const second = await services.sessionService.refresh(first.refreshToken, CLIENT);
      expect(second.refreshToken).not.toBe(first.refreshToken);
      expect(second.sessionId).not.toBe(first.sessionId);
      await expect(services.accessTokens.verify(second.accessToken)).resolves.toMatchObject({ sessionId: second.sessionId });

      const oldSession = await services.sessions.findByRefreshTokenHash(hashOpaqueToken(first.refreshToken));
      expect(oldSession).toMatchObject({ revokedReason: 'ROTATED' });
      const newSession = await services.sessions.findByRefreshTokenHash(hashOpaqueToken(second.refreshToken));
      expect(newSession?.tokenFamily).toBe(oldSession?.tokenFamily);
    });

    it('phát hiện token cũ bị dùng lại: thu hồi cả token family và ghi audit', async () => {
      const services = createIdentityServices();
      const first = await loginMember(services);
      const second = await services.sessionService.refresh(first.refreshToken, CLIENT);

      await expectAuthError(services.sessionService.refresh(first.refreshToken, CLIENT), 'AUTH_SESSION_REVOKED');
      await expectAuthError(services.sessionService.refresh(second.refreshToken, CLIENT), 'AUTH_SESSION_REVOKED');

      const familySessions = [...services.store.sessions.values()];
      expect(familySessions.every((session) => session.revokedAt)).toBe(true);
      expect(familySessions.some((session) => session.revokedReason === 'REUSE_DETECTED')).toBe(true);
      expect(services.audit.types()).toContain('REFRESH_TOKEN_REUSED');
    });

    it('từ chối token không tồn tại và token hết hạn', async () => {
      const services = createIdentityServices();
      const first = await loginMember(services);

      await expectAuthError(services.sessionService.refresh('unknown-token', CLIENT), 'AUTH_TOKEN_INVALID');
      services.clock.advanceDays(services.config.auth.refreshTokenTtlDays + 1);
      await expectAuthError(services.sessionService.refresh(first.refreshToken, CLIENT), 'AUTH_TOKEN_EXPIRED');
    });

    it('thu hồi session khi user bị khóa', async () => {
      const services = createIdentityServices();
      const first = await loginMember(services);
      const user = await services.users.findByNormalizedEmail('member@example.test');
      services.store.setStatus(user!.id, 'SUSPENDED');

      await expectAuthError(services.sessionService.refresh(first.refreshToken, CLIENT), 'AUTH_ACCOUNT_DISABLED');
      expect([...services.store.sessions.values()][0].revokedReason).toBe('ACCOUNT_INACTIVE');
    });
  });

  describe('logout', () => {
    it('logout thu hồi session hiện tại; an toàn khi không có token hoặc token lạ', async () => {
      const services = createIdentityServices();
      const login = await loginMember(services);

      await services.sessionService.logout(login.refreshToken, CLIENT);
      await expectAuthError(services.sessionService.refresh(login.refreshToken, CLIENT), 'AUTH_SESSION_REVOKED');
      await expect(services.sessionService.logout(undefined, CLIENT)).resolves.toBeUndefined();
      await expect(services.sessionService.logout('unknown-token', CLIENT)).resolves.toBeUndefined();
      expect(services.audit.types()).toContain('LOGOUT');
    });

    it('logout-all thu hồi mọi session của user, không ảnh hưởng user khác', async () => {
      const services = createIdentityServices();
      const firstDevice = await loginMember(services);
      const secondDevice = await services.login.login({ identifier: 'member@example.test', password: PASSWORD }, CLIENT);
      const other = await loginMember(services, 'other@example.test');
      const user = await services.users.findByNormalizedEmail('member@example.test');

      await services.sessionService.logoutAll(user!.id, CLIENT);

      await expectAuthError(services.sessionService.refresh(firstDevice.refreshToken, CLIENT), 'AUTH_SESSION_REVOKED');
      await expectAuthError(services.sessionService.refresh(secondDevice.refreshToken, CLIENT), 'AUTH_SESSION_REVOKED');
      await expect(services.sessionService.refresh(other.refreshToken, CLIENT)).resolves.toBeDefined();
      expect(services.audit.types()).toContain('LOGOUT_ALL');
    });
  });

  describe('list và revoke', () => {
    it('liệt kê session đang hoạt động của chính user, đánh dấu session hiện tại, không lộ hash/IP', async () => {
      const services = createIdentityServices();
      const current = await loginMember(services);
      await services.login.login({ identifier: 'member@example.test', password: PASSWORD }, CLIENT);
      const user = await services.users.findByNormalizedEmail('member@example.test');

      const sessions = await services.sessionService.list(user!.id, current.sessionId);
      expect(sessions).toHaveLength(2);
      expect(sessions.filter((session) => session.isCurrent).map((session) => session.id)).toEqual([current.sessionId]);
      for (const session of sessions) {
        expect(Object.keys(session).sort()).toEqual(['expiresAt', 'id', 'isCurrent', 'lastUsedAt', 'userAgent']);
      }
    });

    it('user thu hồi được session của mình nhưng không thu hồi được session của người khác', async () => {
      const services = createIdentityServices();
      const mine = await loginMember(services);
      const theirs = await loginMember(services, 'other@example.test');
      const me = await services.users.findByNormalizedEmail('member@example.test');

      await expectAuthError(services.sessionService.revoke(me!.id, theirs.sessionId, CLIENT), 'AUTH_SESSION_NOT_FOUND');
      await expect(services.sessionService.refresh(theirs.refreshToken, CLIENT)).resolves.toBeDefined();

      await services.sessionService.revoke(me!.id, mine.sessionId, CLIENT);
      await expectAuthError(services.sessionService.refresh(mine.refreshToken, CLIENT), 'AUTH_SESSION_REVOKED');
      expect(services.audit.types()).toContain('SESSION_REVOKED');
    });
  });
});
