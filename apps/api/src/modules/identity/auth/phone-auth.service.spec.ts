import {
  CLIENT,
  createIdentityServices,
  NORMALIZED_PHONE,
  PASSWORD,
  PHONE,
  registerVerifiedPhoneMember,
} from '../../../../test/support/identity-services.js';
import { AuthError } from '../shared/auth-error.js';

async function errorCode(promise: Promise<unknown>): Promise<string | undefined> {
  const error = await promise.catch((caught: unknown) => caught);
  return error instanceof AuthError ? error.code : undefined;
}

const NEW_PASSWORD = 'a completely new passphrase';

describe('PhoneAuthService', () => {
  describe('đăng ký', () => {
    it('tạo MEMBER chờ xác minh, gửi OTP; xác minh xong thì ACTIVE và đăng nhập luôn', async () => {
      const services = createIdentityServices();
      const issued = await services.phoneAuth.register(
        { fullName: ' Nguyễn Văn A ', phone: PHONE, password: PASSWORD, email: 'A@Example.test' },
        CLIENT,
      );
      expect(issued).toEqual({ resendAfterSeconds: 60, expiresInSeconds: 300 });

      const pending = await services.users.findByNormalizedPhone(NORMALIZED_PHONE);
      expect(pending).toMatchObject({
        status: 'PENDING_VERIFICATION',
        displayName: 'Nguyễn Văn A',
        normalizedEmail: 'a@example.test',
        emailVerifiedAt: null,
        roles: ['MEMBER'],
      });
      expect(pending?.passwordHash).not.toContain(PASSWORD);

      const tokens = await services.phoneAuth.verifyRegistration(
        PHONE,
        services.sms.lastCodeFor(NORMALIZED_PHONE, 'REGISTER'),
        PASSWORD,
        CLIENT,
      );
      expect(tokens.accessToken).toEqual(expect.any(String));
      const active = await services.users.findByNormalizedPhone(NORMALIZED_PHONE);
      expect(active?.status).toBe('ACTIVE');
      expect(active?.phoneVerifiedAt).toEqual(services.clock.now());
      expect(services.audit.types()).toEqual(
        expect.arrayContaining(['USER_REGISTERED', 'PHONE_VERIFIED', 'LOGIN_SUCCEEDED']),
      );
    });

    it('số đã có tài khoản: cùng phản hồi, chủ số nhận SMS báo, không tạo tài khoản mới', async () => {
      const services = createIdentityServices();
      await registerVerifiedPhoneMember(services);
      services.clock.advanceMinutes(2);

      const issued = await services.phoneAuth.register(
        { fullName: 'Kẻ khác', phone: '+84912345678', password: 'another password 123', email: null },
        CLIENT,
      );
      expect(issued).toEqual({ resendAfterSeconds: 60, expiresInSeconds: 300 });
      expect(services.store.users.size).toBe(1);
      expect(services.sms.sent.at(-1)).toEqual({ type: 'ACCOUNT_ALREADY_EXISTS', to: NORMALIZED_PHONE });
      const user = await services.users.findByNormalizedPhone(NORMALIZED_PHONE);
      expect(user?.displayName).toBe('Nguyễn Văn A');
    });

    it('đăng ký lại số chưa xác minh thì ghi đè thông tin và gửi mã mới', async () => {
      const services = createIdentityServices();
      await services.phoneAuth.register({ fullName: 'Lần một', phone: PHONE, password: PASSWORD, email: null }, CLIENT);
      services.clock.advanceMinutes(2);
      await services.phoneAuth.register({ fullName: 'Lần hai', phone: PHONE, password: NEW_PASSWORD, email: null }, CLIENT);

      expect(services.store.users.size).toBe(1);
      const code = services.sms.lastCodeFor(NORMALIZED_PHONE, 'REGISTER');
      await services.phoneAuth.verifyRegistration(PHONE, code, NEW_PASSWORD, CLIENT);
      await expect(
        services.phoneAuth.loginWithPassword({ phone: PHONE, password: NEW_PASSWORD, remember: true }, CLIENT),
      ).resolves.toBeDefined();
    });

    it('người khác đăng ký đè số chưa xác minh: chủ số nhập mã không kích hoạt tài khoản với mật khẩu của kẻ đè', async () => {
      const services = createIdentityServices();
      await services.phoneAuth.register({ fullName: 'Chủ số', phone: PHONE, password: PASSWORD, email: null }, CLIENT);
      services.clock.advanceMinutes(2);
      // Kẻ tấn công không giữ số, chỉ biết số điện thoại: đăng ký đè bằng mật khẩu của mình.
      await services.phoneAuth.register({ fullName: 'Kẻ đè', phone: PHONE, password: NEW_PASSWORD, email: null }, CLIENT);
      const code = services.sms.lastCodeFor(NORMALIZED_PHONE, 'REGISTER');

      // Chủ số nhập mã nhận được cùng mật khẩu của mình: bị từ chối, tài khoản vẫn chờ xác minh.
      const error = await services.phoneAuth.verifyRegistration(PHONE, code, PASSWORD, CLIENT).catch((caught: unknown) => caught);
      expect((error as AuthError).code).toBe('AUTH_INVALID_CREDENTIALS');
      const pending = await services.users.findByNormalizedPhone(NORMALIZED_PHONE);
      expect(pending?.status).toBe('PENDING_VERIFICATION');
      expect(pending?.phoneVerifiedAt).toBeNull();
      expect(services.audit.types()).toContain('OTP_VERIFICATION_FAILED');

      // Kẻ đè không đăng nhập được (tài khoản chưa xác minh) và không có mã để kích hoạt.
      const login = await services.phoneAuth
        .loginWithPassword({ phone: PHONE, password: NEW_PASSWORD, remember: false }, CLIENT)
        .catch((caught: unknown) => caught);
      expect((login as AuthError).code).toBe('AUTH_PHONE_NOT_VERIFIED');

      // Chủ số đăng ký lại bằng mật khẩu của mình rồi xác minh: thành công, mật khẩu của kẻ đè mất hiệu lực.
      services.clock.advanceMinutes(2);
      await services.phoneAuth.register({ fullName: 'Chủ số', phone: PHONE, password: PASSWORD, email: null }, CLIENT);
      await services.phoneAuth.verifyRegistration(PHONE, services.sms.lastCodeFor(NORMALIZED_PHONE, 'REGISTER'), PASSWORD, CLIENT);
      const stolen = await services.phoneAuth
        .loginWithPassword({ phone: PHONE, password: NEW_PASSWORD, remember: false }, CLIENT)
        .catch((caught: unknown) => caught);
      expect((stolen as AuthError).code).toBe('AUTH_INVALID_CREDENTIALS');
      await expect(
        services.phoneAuth.loginWithPassword({ phone: PHONE, password: PASSWORD, remember: false }, CLIENT),
      ).resolves.toBeDefined();
    });

    it('mật khẩu bị đổi giữa lúc kiểm tra và lúc kích hoạt: không kích hoạt (UPDATE có điều kiện)', async () => {
      const services = createIdentityServices();
      await services.phoneAuth.register({ fullName: 'Chủ số', phone: PHONE, password: PASSWORD, email: null }, CLIENT);
      const user = await services.users.findByNormalizedPhone(NORMALIZED_PHONE);
      expect(await services.users.activatePendingPhoneMember(user!.id, services.clock.now(), 'hash-khac')).toBe(false);
      expect((await services.users.findById(user!.id))?.status).toBe('PENDING_VERIFICATION');
      expect(await services.users.activatePendingPhoneMember(user!.id, services.clock.now(), user!.passwordHash)).toBe(true);
      expect((await services.users.findById(user!.id))?.status).toBe('ACTIVE');
    });

    it('email đã thuộc tài khoản khác bị bỏ qua, không báo lỗi', async () => {
      const services = createIdentityServices();
      services.store.seedUser({ email: 'taken@example.test', passwordHash: 'x' });
      await services.phoneAuth.register(
        { fullName: 'Nguyễn Văn A', phone: PHONE, password: PASSWORD, email: 'taken@example.test' },
        CLIENT,
      );
      expect((await services.users.findByNormalizedPhone(NORMALIZED_PHONE))?.email).toBeNull();
    });
  });

  describe('đăng nhập bằng mật khẩu', () => {
    it('chưa xác minh số: báo AUTH_PHONE_NOT_VERIFIED sau khi đúng mật khẩu', async () => {
      const services = createIdentityServices();
      await services.phoneAuth.register({ fullName: 'Nguyễn Văn A', phone: PHONE, password: PASSWORD, email: null }, CLIENT);
      expect(
        await errorCode(services.phoneAuth.loginWithPassword({ phone: PHONE, password: PASSWORD, remember: false }, CLIENT)),
      ).toBe('AUTH_PHONE_NOT_VERIFIED');
    });

    it('sai mật khẩu và số không tồn tại trả cùng một lỗi', async () => {
      const services = createIdentityServices();
      await registerVerifiedPhoneMember(services);
      for (const phone of [PHONE, '0987654321']) {
        expect(
          await errorCode(services.phoneAuth.loginWithPassword({ phone, password: 'wrong password!!', remember: false }, CLIENT)),
        ).toBe('AUTH_INVALID_CREDENTIALS');
      }
    });

    it('sai 5 lần thì khóa 15 phút (cả mật khẩu đúng cũng bị từ chối); OTP vẫn đăng nhập được', async () => {
      const services = createIdentityServices();
      await registerVerifiedPhoneMember(services);
      const attempt = (password: string) =>
        errorCode(services.phoneAuth.loginWithPassword({ phone: PHONE, password, remember: false }, CLIENT));

      for (let failed = 0; failed < 5; failed += 1) expect(await attempt('wrong password!!')).toBe('AUTH_INVALID_CREDENTIALS');
      expect(services.audit.types()).toContain('LOGIN_LOCKED');
      expect(await attempt(PASSWORD)).toBe('AUTH_INVALID_CREDENTIALS');

      services.clock.advanceMinutes(2);
      await services.phoneAuth.sendOtp('LOGIN', PHONE, CLIENT);
      const code = services.sms.lastCodeFor(NORMALIZED_PHONE, 'LOGIN');
      await expect(services.phoneAuth.loginWithOtp({ phone: PHONE, code, remember: false }, CLIENT)).resolves.toBeDefined();
      // Đăng nhập thành công xóa khóa.
      expect(await attempt(PASSWORD)).toBeUndefined();
    });

    it('hết thời gian khóa thì đăng nhập lại được', async () => {
      const services = createIdentityServices();
      await registerVerifiedPhoneMember(services);
      for (let failed = 0; failed < 5; failed += 1) {
        await services.phoneAuth.loginWithPassword({ phone: PHONE, password: 'wrong password!!', remember: false }, CLIENT).catch(() => null);
      }
      services.clock.advanceMinutes(16);
      await expect(
        services.phoneAuth.loginWithPassword({ phone: PHONE, password: PASSWORD, remember: false }, CLIENT),
      ).resolves.toBeDefined();
    });

    it('"Ghi nhớ đăng nhập": phiên 30 ngày; không chọn thì phiên 24 giờ, kể cả sau khi rotate', async () => {
      const services = createIdentityServices();
      await registerVerifiedPhoneMember(services);

      const remembered = await services.phoneAuth.loginWithPassword({ phone: PHONE, password: PASSWORD, remember: true }, CLIENT);
      expect(remembered.persistent).toBe(true);

      const short = await services.phoneAuth.loginWithPassword({ phone: PHONE, password: PASSWORD, remember: false }, CLIENT);
      expect(short.persistent).toBe(false);
      expect(services.store.sessions.get(short.sessionId)?.expiresAt).toEqual(
        new Date(services.clock.now().getTime() + 24 * 3_600_000),
      );
      services.clock.advanceMinutes(30);
      const rotated = await services.sessionService.refresh(short.refreshToken, CLIENT);
      expect(rotated.persistent).toBe(false);
      expect(services.store.sessions.get(rotated.sessionId)?.expiresAt).toEqual(
        new Date(services.clock.now().getTime() + 24 * 3_600_000),
      );
    });
  });

  describe('OTP công khai', () => {
    it('số không có tài khoản: cùng phản hồi, không gửi SMS', async () => {
      const services = createIdentityServices();
      expect(await services.phoneAuth.sendOtp('LOGIN', '0987654321', CLIENT)).toEqual({
        resendAfterSeconds: 60,
        expiresInSeconds: 300,
      });
      expect(services.sms.sent).toHaveLength(0);
    });
  });

  describe('quên mật khẩu', () => {
    it('đặt lại bằng OTP, thu hồi mọi phiên, mật khẩu cũ hết hiệu lực', async () => {
      const services = createIdentityServices();
      await registerVerifiedPhoneMember(services);
      services.clock.advanceMinutes(2);

      await services.phoneAuth.sendOtp('RESET_PASSWORD', PHONE, CLIENT);
      const code = services.sms.lastCodeFor(NORMALIZED_PHONE, 'RESET_PASSWORD');
      await services.phoneAuth.resetPassword(PHONE, code, NEW_PASSWORD, CLIENT);

      expect([...services.store.sessions.values()].every((session) => session.revokedReason === 'PASSWORD_RESET')).toBe(true);
      expect(
        await errorCode(services.phoneAuth.loginWithPassword({ phone: PHONE, password: PASSWORD, remember: false }, CLIENT)),
      ).toBe('AUTH_INVALID_CREDENTIALS');
      await expect(
        services.phoneAuth.loginWithPassword({ phone: PHONE, password: NEW_PASSWORD, remember: false }, CLIENT),
      ).resolves.toBeDefined();
      // Mã đã dùng không dùng lại được.
      expect(await errorCode(services.phoneAuth.resetPassword(PHONE, code, 'yet another passphrase', CLIENT))).toBe('OTP_INVALID');
    });
  });
});
