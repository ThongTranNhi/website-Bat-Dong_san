import {
  CLIENT,
  createIdentityServices,
  PASSWORD,
  registerVerifiedMember,
} from '../../../../test/support/identity-services.js';
import { AuthError } from '../shared/auth-error.js';

async function expectAuthError(promise: Promise<unknown>, code: string) {
  const error = await promise.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(AuthError);
  expect((error as AuthError).code).toBe(code);
}

describe('LoginService', () => {
  it('đăng nhập thành công: tạo session, trả access token và refresh token, cập nhật lastLoginAt', async () => {
    const services = createIdentityServices();
    const email = await registerVerifiedMember(services);

    const result = await services.login.login({ identifier: 'MEMBER@example.test', password: PASSWORD }, CLIENT);

    expect(result.accessToken).toEqual(expect.any(String));
    expect(result.refreshToken).toEqual(expect.any(String));
    expect(result.expiresIn).toBe(services.config.auth.jwt.ttlSeconds);
    expect(services.store.sessions.size).toBe(1);
    const user = await services.users.findByNormalizedEmail(email);
    expect(user?.lastLoginAt).toEqual(services.clock.now());
    expect(services.audit.types()).toContain('LOGIN_SUCCEEDED');
  });

  it('sai mật khẩu và email không tồn tại trả cùng một lỗi', async () => {
    const services = createIdentityServices();
    await registerVerifiedMember(services);

    await expectAuthError(services.login.login({ identifier: 'member@example.test', password: 'wrong password!!' }, CLIENT), 'AUTH_INVALID_CREDENTIALS');
    await expectAuthError(services.login.login({ identifier: 'nobody@example.test', password: PASSWORD }, CLIENT), 'AUTH_INVALID_CREDENTIALS');
    expect(services.store.sessions.size).toBe(0);
    expect(services.audit.events.filter((event) => event.type === 'LOGIN_FAILED')).toHaveLength(2);
  });

  it('từ chối user chưa xác minh email', async () => {
    const services = createIdentityServices();
    await services.registration.register({ email: 'pending@example.test', password: PASSWORD, displayName: 'P' });
    await expectAuthError(services.login.login({ identifier: 'pending@example.test', password: PASSWORD }, CLIENT), 'AUTH_EMAIL_NOT_VERIFIED');
  });

  it.each(['SUSPENDED', 'DISABLED'] as const)('từ chối user %s', async (status) => {
    const services = createIdentityServices();
    await registerVerifiedMember(services);
    const user = await services.users.findByNormalizedEmail('member@example.test');
    services.store.setStatus(user!.id, status);
    await expectAuthError(services.login.login({ identifier: 'member@example.test', password: PASSWORD }, CLIENT), 'AUTH_ACCOUNT_DISABLED');
  });

  it('chỉ báo trạng thái tài khoản khi mật khẩu đúng (không dò được trạng thái bằng mật khẩu sai)', async () => {
    const services = createIdentityServices();
    await services.registration.register({ email: 'pending@example.test', password: PASSWORD, displayName: 'P' });
    await expectAuthError(services.login.login({ identifier: 'pending@example.test', password: 'wrong password!!' }, CLIENT), 'AUTH_INVALID_CREDENTIALS');
  });

  it('audit đăng nhập thất bại không chứa mật khẩu', async () => {
    const services = createIdentityServices();
    await services.login.login({ identifier: 'x@example.test', password: 'secret-password-123' }, CLIENT).catch(() => undefined);
    expect(JSON.stringify(services.audit.events)).not.toContain('secret-password-123');
  });

  it('mọi lần thất bại trả lời sau ít nhất failureFloorMs (thời gian không lộ định danh có tồn tại hay không)', async () => {
    const services = createIdentityServices();
    services.config.auth.lockout.failureFloorMs = 120;
    for (const identifier of ['nobody@example.test', '0987 654 321']) {
      const started = Date.now();
      await expectAuthError(services.login.login({ identifier, password: PASSWORD }, CLIENT), 'AUTH_INVALID_CREDENTIALS');
      expect(Date.now() - started).toBeGreaterThanOrEqual(115);
    }
  });

  it('không khóa tài khoản khi không có kênh nhận mã (email tắt, chưa có số xác minh): người lạ không chặn hẳn được chủ', async () => {
    const services = createIdentityServices();
    await registerVerifiedMember(services);
    services.config.email.provider = 'none';
    for (let attempt = 0; attempt < 6; attempt += 1) {
      await expectAuthError(services.login.login({ identifier: 'member@example.test', password: 'wrong password!!' }, CLIENT), 'AUTH_INVALID_CREDENTIALS');
    }
    expect(services.audit.types()).not.toContain('LOGIN_LOCKED');
    const result = await services.login.login({ identifier: 'member@example.test', password: PASSWORD }, CLIENT);
    expect(result.accessToken).toEqual(expect.any(String));
  });
});
