import {
  CLIENT,
  createIdentityServices,
  PASSWORD,
  PHONE,
  registerVerifiedPhoneMember,
} from '../../../../test/support/identity-services.js';
import { AuthError } from '../shared/auth-error.js';

async function errorCode(promise: Promise<unknown>): Promise<string | undefined> {
  const error = await promise.catch((caught: unknown) => caught);
  return error instanceof AuthError ? error.code : undefined;
}

const NEW_PHONE = '0987 654 321';
const NEW_PHONE_E164 = '+84987654321';

describe('AccountService', () => {
  it('hồ sơ: không có hash mật khẩu, số hiển thị dạng 0912 345 678', async () => {
    const services = createIdentityServices();
    const { user } = await registerVerifiedPhoneMember(services);
    const profile = await services.account.profile(user.id);
    expect(profile).toMatchObject({ phone: '0912 345 678', email: null, displayName: 'Nguyễn Văn A', role: 'MEMBER' });
    expect(JSON.stringify(profile)).not.toMatch(/hash|argon/i);
  });

  it('cập nhật họ tên; PATCH không gắn email mới (phải qua mã); gỡ email khi còn số đã xác minh', async () => {
    const services = createIdentityServices();
    const { user } = await registerVerifiedPhoneMember(services);

    const updated = await services.account.updateProfile(user, { fullName: 'Trần Thị B' }, CLIENT);
    expect(updated).toMatchObject({ displayName: 'Trần Thị B', email: null });
    expect(await errorCode(services.account.updateProfile(user, { email: 'B@Example.test' }, CLIENT))).toBe(
      'PROFILE_EMAIL_CHANGE_NEEDS_CODE',
    );
    await services.account.requestEmailChange(user, 'B@Example.test', PASSWORD, CLIENT);
    await services.account.confirmEmailChange(user, 'B@Example.test', services.email.lastCodeFor('b@example.test', 'VERIFY_EMAIL'), CLIENT);
    const withEmail = (await services.users.findById(user.id))!;
    // Gỡ email đã xác minh cần mật khẩu; email cũ nhận thông báo.
    expect(await errorCode(services.account.updateProfile(withEmail, { email: '' }, CLIENT))).toBe('AUTH_CURRENT_PASSWORD_INVALID');
    expect((await services.account.updateProfile(withEmail, { email: '', currentPassword: PASSWORD }, CLIENT)).email).toBeNull();
    expect(services.email.typesSentTo('b@example.test')).toContain('EMAIL_CHANGED');
  });

  it('tài khoản chỉ có email không được xóa email', async () => {
    const services = createIdentityServices();
    const user = services.store.seedUser({ email: 'staff@example.test', passwordHash: 'x' });
    expect(await errorCode(services.account.updateProfile(user, { email: null }, CLIENT))).toBe('PROFILE_EMAIL_REQUIRED');
  });

  it('đổi số điện thoại bằng OTP gửi tới số mới', async () => {
    const services = createIdentityServices();
    const { user } = await registerVerifiedPhoneMember(services);
    await services.account.requestPhoneChange(user, NEW_PHONE, CLIENT);
    const code = services.sms.lastCodeFor(NEW_PHONE_E164, 'CHANGE_PHONE');

    const profile = await services.account.confirmPhoneChange(user, NEW_PHONE, code, CLIENT);
    expect(profile.phone).toBe('0987 654 321');
    expect(await services.users.findByNormalizedPhone('+84912345678')).toBeNull();
  });

  it('số mới đã thuộc tài khoản khác: cùng phản hồi, không gửi SMS, không đổi được', async () => {
    const services = createIdentityServices();
    const { user } = await registerVerifiedPhoneMember(services);
    await registerVerifiedPhoneMember(services, NEW_PHONE, NEW_PHONE_E164);
    const sentBefore = services.sms.sent.length;
    services.clock.advanceMinutes(2);

    await expect(services.account.requestPhoneChange(user, NEW_PHONE, CLIENT)).resolves.toEqual({
      resendAfterSeconds: 60,
      expiresInSeconds: 300,
    });
    expect(services.sms.sent).toHaveLength(sentBefore);
    expect(await errorCode(services.account.confirmPhoneChange(user, NEW_PHONE, '123456', CLIENT))).toBe('OTP_INVALID');
  });

  it('mã đổi số của người khác không dùng được cho tài khoản này', async () => {
    const services = createIdentityServices();
    const { user: first } = await registerVerifiedPhoneMember(services);
    const { user: second } = await registerVerifiedPhoneMember(services, '0358 123 456', '+84358123456');
    await services.account.requestPhoneChange(first, NEW_PHONE, CLIENT);
    const code = services.sms.lastCodeFor(NEW_PHONE_E164, 'CHANGE_PHONE');
    expect(await errorCode(services.account.confirmPhoneChange(second, NEW_PHONE, code, CLIENT))).toBe('OTP_INVALID');
  });

  it('đổi mật khẩu: cần mật khẩu hiện tại, giữ phiên hiện tại, thu hồi phiên khác', async () => {
    const services = createIdentityServices();
    const { user, tokens: current } = await registerVerifiedPhoneMember(services);
    const other = await services.phoneAuth.loginWithPassword({ phone: PHONE, password: PASSWORD, remember: true }, CLIENT);

    expect(
      await errorCode(services.account.changePassword(user, current.sessionId, 'wrong password!!', 'new passphrase 123', CLIENT)),
    ).toBe('AUTH_CURRENT_PASSWORD_INVALID');

    await services.account.changePassword(user, current.sessionId, PASSWORD, 'new passphrase 123', CLIENT);
    expect(services.store.sessions.get(current.sessionId)?.revokedAt).toBeNull();
    expect(services.store.sessions.get(other.sessionId)?.revokedReason).toBe('PASSWORD_RESET');
  });

  it('yêu cầu xóa tài khoản được ghi nhận một lần', async () => {
    const services = createIdentityServices();
    const { user } = await registerVerifiedPhoneMember(services);
    const first = await services.account.requestDeletion(user, CLIENT);
    services.clock.advanceMinutes(5);
    const second = await services.account.requestDeletion(user, CLIENT);
    expect(first.deletionRequestedAt).not.toBeNull();
    expect(second.deletionRequestedAt).toBe(first.deletionRequestedAt);
  });

  describe('xác minh minh họa (Business Demo)', () => {
    it('DEMO_MODE tắt → DEMO_MODE_DISABLED, không ghi gì', async () => {
      const services = createIdentityServices();
      const { user } = await registerVerifiedPhoneMember(services);
      expect(await errorCode(services.account.completeDemoVerification(user, 'IDENTITY', CLIENT))).toBe('DEMO_MODE_DISABLED');
      expect((await services.users.findById(user.id))?.demoIdentityVerifiedAt).toBeNull();
    });

    it('lưu theo tài khoản, lặp lại không đổi mốc thời gian; không đánh dấu email đã xác minh thật', async () => {
      const services = createIdentityServices({ demoMode: true });
      const owner = services.store.seedUser({ email: 'owner@example.test', passwordHash: 'x' });
      const other = services.store.seedUser({ email: 'other@example.test', passwordHash: 'x' });
      const first = await services.account.completeDemoVerification(owner, 'EMAIL', CLIENT);
      expect(first.demoEmailVerifiedAt).toEqual(expect.any(String));
      const again = await services.account.completeDemoVerification(owner, 'EMAIL', CLIENT);
      expect(again.demoEmailVerifiedAt).toBe(first.demoEmailVerifiedAt);
      expect(again.demoIdentityVerifiedAt).toBeNull();
      expect((await services.users.findById(other.id))?.demoEmailVerifiedAt).toBeNull();
      const stored = await services.users.findById(owner.id);
      expect(stored?.emailVerifiedAt).toEqual(owner.emailVerifiedAt);
    });

    it('bước email cần tài khoản có email', async () => {
      const services = createIdentityServices({ demoMode: true });
      const { user } = await registerVerifiedPhoneMember(services);
      expect(await errorCode(services.account.completeDemoVerification(user, 'EMAIL', CLIENT))).toBe('PROFILE_EMAIL_NOT_SET');
    });
  });
});
