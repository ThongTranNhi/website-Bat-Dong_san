import {
  CLIENT,
  createIdentityServices,
  PASSWORD,
  registerVerifiedMember,
} from '../../../../test/support/identity-services.js';
import { AuthError } from '../shared/auth-error.js';

const NEW_PASSWORD = 'a brand new passphrase';

async function expectAuthError(promise: Promise<unknown>, code: string) {
  const error = await promise.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(AuthError);
  expect((error as AuthError).code).toBe(code);
}

async function setup() {
  const services = createIdentityServices();
  await registerVerifiedMember(services);
  const login = await services.login.login({ identifier: 'member@example.test', password: PASSWORD }, CLIENT);
  return { services, login };
}

describe('PasswordResetService', () => {
  it('phản hồi giống nhau cho email tồn tại và không tồn tại; chỉ gửi email khi tồn tại', async () => {
    const { services } = await setup();
    const sentBefore = services.email.sent.length;

    await expect(services.passwordReset.requestReset('MEMBER@example.test', CLIENT)).resolves.toBeUndefined();
    await expect(services.passwordReset.requestReset('nobody@example.test', CLIENT)).resolves.toBeUndefined();

    expect(services.email.sent.slice(sentBefore).map((email) => email.type)).toEqual(['PASSWORD_RESET']);
    expect(services.audit.types()).toContain('PASSWORD_RESET_REQUESTED');
  });

  it('đặt lại mật khẩu, thu hồi mọi session; mật khẩu cũ không còn dùng được', async () => {
    const { services, login } = await setup();
    await services.passwordReset.requestReset('member@example.test', CLIENT);
    const token = services.email.lastTokenFor('PASSWORD_RESET', 'member@example.test');

    await services.passwordReset.resetPassword(token, NEW_PASSWORD, CLIENT);

    await expectAuthError(services.sessionService.refresh(login.refreshToken, CLIENT), 'AUTH_SESSION_REVOKED');
    await expectAuthError(services.login.login({ identifier: 'member@example.test', password: PASSWORD }, CLIENT), 'AUTH_INVALID_CREDENTIALS');
    await expect(services.login.login({ identifier: 'member@example.test', password: NEW_PASSWORD }, CLIENT)).resolves.toBeDefined();
    expect(services.audit.types()).toContain('PASSWORD_RESET_COMPLETED');
  });

  it('token reset chỉ dùng được một lần', async () => {
    const { services } = await setup();
    await services.passwordReset.requestReset('member@example.test', CLIENT);
    const token = services.email.lastTokenFor('PASSWORD_RESET', 'member@example.test');

    await services.passwordReset.resetPassword(token, NEW_PASSWORD, CLIENT);
    await expectAuthError(services.passwordReset.resetPassword(token, 'yet another passphrase', CLIENT), 'AUTH_TOKEN_INVALID');
  });

  it('token reset hết hạn bị từ chối', async () => {
    const { services } = await setup();
    await services.passwordReset.requestReset('member@example.test', CLIENT);
    const token = services.email.lastTokenFor('PASSWORD_RESET', 'member@example.test');
    services.clock.advanceMinutes(services.config.auth.passwordResetTtlMinutes + 1);

    await expectAuthError(services.passwordReset.resetPassword(token, NEW_PASSWORD, CLIENT), 'AUTH_TOKEN_EXPIRED');
  });

  it('yêu cầu mới vô hiệu token reset cũ', async () => {
    const { services } = await setup();
    await services.passwordReset.requestReset('member@example.test', CLIENT);
    const oldToken = services.email.lastTokenFor('PASSWORD_RESET', 'member@example.test');
    await services.passwordReset.requestReset('member@example.test', CLIENT);

    await expectAuthError(services.passwordReset.resetPassword(oldToken, NEW_PASSWORD, CLIENT), 'AUTH_TOKEN_INVALID');
  });

  it('không gửi email reset cho tài khoản chưa xác minh hoặc bị khóa', async () => {
    const services = createIdentityServices();
    await services.registration.register({ email: 'pending@example.test', password: PASSWORD, displayName: 'P' });
    const sentBefore = services.email.sent.length;

    await services.passwordReset.requestReset('pending@example.test', CLIENT);
    expect(services.email.sent).toHaveLength(sentBefore);
  });
});
