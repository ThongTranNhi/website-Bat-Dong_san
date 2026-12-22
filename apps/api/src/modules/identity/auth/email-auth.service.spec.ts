import {
  CLIENT,
  createIdentityServices,
  type IdentityServices,
  NORMALIZED_PHONE,
  PASSWORD,
  PHONE,
  registerVerifiedPhoneMember,
} from '../../../../test/support/identity-services.js';
import { AuthError } from '../shared/auth-error.js';

const EMAIL = 'Thanh.Vien@Example.TEST';
const NORMALIZED_EMAIL = 'thanh.vien@example.test';
const NEW_PASSWORD = 'mat khau moi that dai 2026';

async function failure(promise: Promise<unknown>): Promise<AuthError> {
  const error = await promise.catch((caught: unknown) => caught);
  if (!(error instanceof AuthError)) throw new Error(`Expected AuthError, got ${String(error)}`);
  return error;
}

function details(error: AuthError): unknown {
  return (error.getResponse() as { details?: string[] }).details;
}

async function register(services: IdentityServices, overrides: Partial<{ email: string; phone: string; password: string }> = {}) {
  return services.emailAuth.register(
    { fullName: 'Nguyễn Thị B', email: EMAIL, phone: PHONE, password: PASSWORD, ...overrides },
    CLIENT,
  );
}

/** Đăng ký + xác minh bằng mã email; trả token phiên đầu tiên. */
async function registerVerified(services: IdentityServices) {
  await register(services);
  return services.emailAuth.verifyRegistration(EMAIL, services.email.lastCodeFor(NORMALIZED_EMAIL, 'REGISTER'), PASSWORD, CLIENT);
}

describe('EmailAuthService', () => {
  describe('đăng ký 2 bước', () => {
    it('bước 1 tạo tài khoản chờ xác minh và gửi mã tới email; phản hồi không chứa mã', async () => {
      const services = createIdentityServices();
      const result = await register(services);
      expect(result).toEqual({ kind: 'CODE_SENT', issued: { resendAfterSeconds: 60, expiresInSeconds: 300 } });

      const pending = await services.users.findByNormalizedEmail(NORMALIZED_EMAIL);
      expect(pending).toMatchObject({
        status: 'PENDING_VERIFICATION',
        email: EMAIL,
        normalizedPhone: NORMALIZED_PHONE,
        emailVerifiedAt: null,
        phoneVerifiedAt: null,
        displayName: 'Nguyễn Thị B',
        roles: ['MEMBER'],
      });
      expect(pending?.passwordHash).not.toContain(PASSWORD);
      expect(services.email.typesSentTo(NORMALIZED_EMAIL)).toEqual(['OTP_REGISTER']);
      expect(services.sms.sent).toHaveLength(0);
    });

    it('bước 2: mã + mật khẩu đúng → xác minh email, kích hoạt, đăng nhập, gửi email chào mừng; không đánh dấu số đã xác minh', async () => {
      const services = createIdentityServices();
      const tokens = await registerVerified(services);
      expect(tokens.accessToken).toBeTruthy();
      expect(tokens.persistent).toBe(true);

      const active = await services.users.findByNormalizedEmail(NORMALIZED_EMAIL);
      expect(active?.status).toBe('ACTIVE');
      expect(active?.emailVerifiedAt).toEqual(services.clock.now());
      expect(active?.phoneVerifiedAt).toBeNull();
      expect(services.email.typesSentTo(NORMALIZED_EMAIL)).toEqual(['OTP_REGISTER', 'WELCOME']);
      expect(services.audit.types()).toEqual(expect.arrayContaining(['USER_REGISTERED', 'EMAIL_VERIFIED', 'LOGIN_SUCCEEDED']));
    });

    it('mã sai, mã đã dùng, mã hết hạn đều bị từ chối', async () => {
      const services = createIdentityServices();
      await register(services);
      const code = services.email.lastCodeFor(NORMALIZED_EMAIL, 'REGISTER');
      const wrong = code === '000000' ? '111111' : '000000';
      expect((await failure(services.emailAuth.verifyRegistration(EMAIL, wrong, PASSWORD, CLIENT))).code).toBe('OTP_INVALID');

      await services.emailAuth.verifyRegistration(EMAIL, code, PASSWORD, CLIENT);
      expect((await failure(services.emailAuth.verifyRegistration(EMAIL, code, PASSWORD, CLIENT))).code).toBe('OTP_INVALID');

      const other = createIdentityServices();
      await register(other);
      const expiring = other.email.lastCodeFor(NORMALIZED_EMAIL, 'REGISTER');
      other.clock.advanceMinutes(6);
      expect((await failure(other.emailAuth.verifyRegistration(EMAIL, expiring, PASSWORD, CLIENT))).code).toBe('OTP_INVALID');
    });

    it('gửi lại mã: mã mới làm mã cũ mất hiệu lực', async () => {
      const services = createIdentityServices();
      await register(services);
      const first = services.email.lastCodeFor(NORMALIZED_EMAIL, 'REGISTER');
      expect((await failure(services.emailAuth.sendOtp('REGISTER', EMAIL, CLIENT))).code).toBe('OTP_RESEND_TOO_SOON');
      services.clock.advanceMinutes(1);
      await services.emailAuth.sendOtp('REGISTER', EMAIL, CLIENT);
      const second = services.email.lastCodeFor(NORMALIZED_EMAIL, 'REGISTER');
      if (first !== second) {
        expect((await failure(services.emailAuth.verifyRegistration(EMAIL, first, PASSWORD, CLIENT))).code).toBe('OTP_INVALID');
      }
      await expect(services.emailAuth.verifyRegistration(EMAIL, second, PASSWORD, CLIENT)).resolves.toBeDefined();
    });

    it('email đã xác minh / số thuộc tài khoản khác: AUTH_ACCOUNT_EXISTS kèm đúng trường, không gửi mã', async () => {
      const services = createIdentityServices();
      await registerVerified(services);
      const sentBefore = services.email.sent.length;

      const both = await failure(register(services));
      expect(both.code).toBe('AUTH_ACCOUNT_EXISTS');
      expect(details(both)).toEqual(['field=email', 'field=phone']);
      expect(details(await failure(register(services, { phone: '0987 654 321' })))).toEqual(['field=email']);
      expect(services.email.sent).toHaveLength(sentBefore);
    });

    it('số liên hệ (chưa xác minh) của tài khoản đã kích hoạt: KHÔNG chặn chủ số thật, KHÔNG gỡ khỏi tài khoản kia', async () => {
      const services = createIdentityServices();
      await registerVerified(services); // đăng ký bằng email: số chỉ là số liên hệ, chưa xác minh
      services.clock.advanceMinutes(2);
      await register(services, { email: 'chu-so@example.test' });
      // Tài khoản kia giữ nguyên số (chưa ai chứng minh sở hữu); tài khoản mới tạo chưa có số và kích hoạt được.
      expect((await services.users.findByNormalizedEmail(NORMALIZED_EMAIL))?.normalizedPhone).toBe(NORMALIZED_PHONE);
      await services.emailAuth.verifyRegistration('chu-so@example.test', services.email.lastCodeFor('chu-so@example.test', 'REGISTER'), PASSWORD, CLIENT);
      const created = await services.users.findByNormalizedEmail('chu-so@example.test');
      expect(created).toMatchObject({ status: 'ACTIVE', normalizedPhone: null });
    });

    it('số chưa xác minh ở tài khoản khác VÀ email cũng chưa gắn được: vẫn báo trùng số (tài khoản mới phải có định danh)', async () => {
      const services = createIdentityServices();
      // Tài khoản SMS giữ email EMAIL (chưa xác minh) ...
      await services.phoneAuth.register({ fullName: 'Người khác', phone: '0987 654 321', password: PASSWORD, email: EMAIL }, CLIENT);
      await services.phoneAuth.verifyRegistration('0987 654 321', services.sms.lastCodeFor('+84987654321', 'REGISTER'), PASSWORD, CLIENT);
      // ... và tài khoản email khác giữ số PHONE (chưa xác minh).
      await register(services, { email: 'khac@example.test' });
      await services.emailAuth.verifyRegistration('khac@example.test', services.email.lastCodeFor('khac@example.test', 'REGISTER'), PASSWORD, CLIENT);
      services.clock.advanceMinutes(2);
      expect(details(await failure(register(services)))).toEqual(['field=phone']);
    });

    describe('email đang nằm CHƯA xác minh ở tài khoản khác', () => {
      // Tài khoản SMS (số đã xác minh) tự điền email của người khác; email đó chưa xác minh.
      async function squatted(services: IdentityServices) {
        await services.phoneAuth.register({ fullName: 'Người khác', phone: '0987 654 321', password: PASSWORD, email: EMAIL }, CLIENT);
        const holder = (await services.users.findByNormalizedEmail(NORMALIZED_EMAIL))!;
        await services.phoneAuth.verifyRegistration('0987 654 321', services.sms.lastCodeFor(holder.normalizedPhone!, 'REGISTER'), PASSWORD, CLIENT);
        services.clock.advanceMinutes(2);
        return holder;
      }

      it('bước 1 không sửa tài khoản kia; chỉ khi nhập đúng mã email thì email mới được chuyển sang', async () => {
        const services = createIdentityServices();
        const holder = await squatted(services);
        await register(services);
        // Chưa chứng minh sở hữu: tài khoản kia giữ nguyên email.
        expect((await services.users.findById(holder.id))?.normalizedEmail).toBe(NORMALIZED_EMAIL);
        const pending = (await services.users.findByNormalizedPhone(NORMALIZED_PHONE))!;
        expect(pending).toMatchObject({ status: 'PENDING_VERIFICATION', normalizedEmail: null });

        // Gửi lại mã vẫn tới đúng tài khoản chờ.
        services.clock.advanceSeconds(61);
        await services.emailAuth.sendOtp('REGISTER', EMAIL, CLIENT);
        const code = services.email.lastCodeFor(NORMALIZED_EMAIL, 'REGISTER');
        await services.emailAuth.verifyRegistration(EMAIL, code, PASSWORD, CLIENT);

        expect((await services.users.findById(holder.id))?.normalizedEmail).toBeNull();
        expect(await services.users.findById(pending.id)).toMatchObject({ status: 'ACTIVE', normalizedEmail: NORMALIZED_EMAIL });
        expect((await services.users.findById(pending.id))?.emailVerifiedAt).not.toBeNull();
      });

      it('sai mật khẩu đang chờ: không kích hoạt, tài khoản kia giữ nguyên email', async () => {
        const services = createIdentityServices();
        const holder = await squatted(services);
        await register(services);
        const code = services.email.lastCodeFor(NORMALIZED_EMAIL, 'REGISTER');
        expect((await failure(services.emailAuth.verifyRegistration(EMAIL, code, NEW_PASSWORD, CLIENT))).code).toBe('AUTH_INVALID_CREDENTIALS');
        expect((await services.users.findById(holder.id))?.normalizedEmail).toBe(NORMALIZED_EMAIL);
      });

      it('tài khoản kia xác minh email trong lúc chờ: người đăng ký nhận AUTH_ACCOUNT_EXISTS, không lấy được email', async () => {
        const services = createIdentityServices();
        const holder = await squatted(services);
        await register(services);
        const code = services.email.lastCodeFor(NORMALIZED_EMAIL, 'REGISTER');
        await services.users.markEmailVerified(holder.id, NORMALIZED_EMAIL, services.clock.now());
        expect(details(await failure(services.emailAuth.verifyRegistration(EMAIL, code, PASSWORD, CLIENT)))).toEqual(['field=email']);
        expect((await services.users.findById(holder.id))?.normalizedEmail).toBe(NORMALIZED_EMAIL);
      });
    });

    it('số đã đăng ký bằng luồng SMS (đã xác minh) cũng bị báo trùng', async () => {
      const services = createIdentityServices();
      await registerVerifiedPhoneMember(services);
      expect(details(await failure(register(services)))).toEqual(['field=phone']);
    });

    it('đăng ký lại khi chưa xác minh: ghi đè; kẻ đăng ký đè không kích hoạt được bằng mã của chủ email', async () => {
      const services = createIdentityServices();
      await register(services);
      // Kẻ khác đăng ký đè cùng email với mật khẩu của họ; mã mới gửi tới hộp thư của chủ email.
      services.clock.advanceMinutes(2);
      await register(services, { password: NEW_PASSWORD });
      const code = services.email.lastCodeFor(NORMALIZED_EMAIL, 'REGISTER');
      // Chủ email nhập mã kèm mật khẩu của mình: không khớp mật khẩu đang chờ → không kích hoạt.
      expect((await failure(services.emailAuth.verifyRegistration(EMAIL, code, PASSWORD, CLIENT))).code).toBe('AUTH_INVALID_CREDENTIALS');
      const pending = await services.users.findByNormalizedEmail(NORMALIZED_EMAIL);
      expect(pending?.status).toBe('PENDING_VERIFICATION');
      // Kẻ đè không có mã (mã đã bị dùng) nên cũng không kích hoạt được.
      expect((await failure(services.emailAuth.verifyRegistration(EMAIL, code, NEW_PASSWORD, CLIENT))).code).toBe('OTP_INVALID');
    });

    it('tài khoản số điện thoại cũ chưa xác minh được dùng lại (không tạo trùng số)', async () => {
      const services = createIdentityServices();
      await services.phoneAuth.register({ fullName: 'Cũ', phone: PHONE, password: PASSWORD, email: null }, CLIENT);
      const legacy = await services.users.findByNormalizedPhone(NORMALIZED_PHONE);
      await register(services);
      const user = await services.users.findByNormalizedEmail(NORMALIZED_EMAIL);
      expect(user?.id).toBe(legacy?.id);
      expect(services.store.users.size).toBe(1);
    });

    it('email và số thuộc hai tài khoản chờ khác nhau: không chặn chủ thật, không sửa tài khoản chờ giữ số', async () => {
      const services = createIdentityServices();
      await register(services, { email: 'a@example.test', phone: '0987 654 321' });
      await register(services, { email: 'b@example.test', phone: PHONE });
      services.clock.advanceMinutes(2);
      await register(services, { email: 'a@example.test', phone: PHONE });
      // Tài khoản chờ giữ email được ghi đè, chưa gắn số; tài khoản chờ giữ số giữ nguyên.
      expect((await services.users.findByNormalizedEmail('a@example.test'))?.normalizedPhone).toBeNull();
      expect((await services.users.findByNormalizedEmail('b@example.test'))?.normalizedPhone).toBe(NORMALIZED_PHONE);
    });

    it('nhà cung cấp email lỗi: báo EMAIL_DELIVERY_FAILED; gửi lại thành công sau thời gian chờ', async () => {
      const services = createIdentityServices();
      services.email.failWith = new AuthError('EMAIL_DELIVERY_FAILED');
      expect((await failure(register(services))).code).toBe('EMAIL_DELIVERY_FAILED');
      services.email.failWith = null;
      services.clock.advanceSeconds(61);
      await services.emailAuth.sendOtp('REGISTER', EMAIL, CLIENT);
      await expect(
        services.emailAuth.verifyRegistration(EMAIL, services.email.lastCodeFor(NORMALIZED_EMAIL, 'REGISTER'), PASSWORD, CLIENT),
      ).resolves.toBeDefined();
    });
  });

  describe('đăng nhập', () => {
    it('email + mật khẩu đăng nhập được; số liên hệ CHƯA xác minh không phải định danh đăng nhập', async () => {
      const services = createIdentityServices();
      await registerVerified(services);
      const byEmail = await services.login.login({ identifier: EMAIL, password: PASSWORD, remember: true }, CLIENT);
      expect(byEmail.persistent).toBe(true);
      // Cùng phản hồi như số không có tài khoản (không lộ số nào gắn với tài khoản nào).
      expect((await failure(services.login.login({ identifier: '+84 912 345 678', password: PASSWORD }, CLIENT))).code).toBe(
        'AUTH_INVALID_CREDENTIALS',
      );
    });

    it('số ĐÃ xác minh + mật khẩu đăng nhập được; rememberMe=false tạo phiên ngắn; email chưa xác minh thì không', async () => {
      const services = createIdentityServices();
      await services.phoneAuth.register({ fullName: 'Nguyễn Văn A', phone: PHONE, password: PASSWORD, email: EMAIL }, CLIENT);
      await services.phoneAuth.verifyRegistration(PHONE, services.sms.lastCodeFor(NORMALIZED_PHONE, 'REGISTER'), PASSWORD, CLIENT);
      const byPhone = await services.login.login({ identifier: '+84 912 345 678', password: PASSWORD, remember: false }, CLIENT);
      expect(byPhone.persistent).toBe(false);
      expect((await failure(services.login.login({ identifier: EMAIL, password: PASSWORD }, CLIENT))).code).toBe('AUTH_INVALID_CREDENTIALS');
    });

    it('chưa xác minh: báo AUTH_EMAIL_NOT_VERIFIED (bằng số: PHONE khi có SMS, EMAIL khi không), chỉ sau khi đúng mật khẩu', async () => {
      const services = createIdentityServices();
      await register(services);
      expect((await failure(services.login.login({ identifier: EMAIL, password: PASSWORD }, CLIENT))).code).toBe('AUTH_EMAIL_NOT_VERIFIED');
      // Có SMS: email nhập kèm ở luồng số chưa được kiểm chứng, nên không hướng người dùng sang email đó.
      expect((await failure(services.login.login({ identifier: PHONE, password: PASSWORD }, CLIENT))).code).toBe('AUTH_PHONE_NOT_VERIFIED');
      services.config.sms.provider = 'none';
      expect((await failure(services.login.login({ identifier: PHONE, password: PASSWORD }, CLIENT))).code).toBe('AUTH_EMAIL_NOT_VERIFIED');
      services.config.sms.provider = 'log';
      expect((await failure(services.login.login({ identifier: EMAIL, password: 'sai mat khau roi' }, CLIENT))).code).toBe(
        'AUTH_INVALID_CREDENTIALS',
      );
    });

    it('sai mật khẩu 5 lần thì khóa 15 phút (kể cả mật khẩu đúng); mã email vẫn đăng nhập được', async () => {
      const services = createIdentityServices();
      await registerVerified(services);
      for (let attempt = 0; attempt < 5; attempt += 1) {
        expect((await failure(services.login.login({ identifier: EMAIL, password: 'sai mat khau roi' }, CLIENT))).code).toBe(
          'AUTH_INVALID_CREDENTIALS',
        );
      }
      expect(services.audit.types()).toContain('LOGIN_LOCKED');
      expect((await failure(services.login.login({ identifier: EMAIL, password: PASSWORD }, CLIENT))).code).toBe('AUTH_INVALID_CREDENTIALS');

      services.clock.advanceMinutes(1);

      await services.emailAuth.sendOtp('LOGIN', EMAIL, CLIENT);
      const tokens = await services.emailAuth.loginWithOtp(
        { email: EMAIL, code: services.email.lastCodeFor(NORMALIZED_EMAIL, 'LOGIN'), remember: false },
        CLIENT,
      );
      expect(tokens.persistent).toBe(false);
    });

    it('mã đăng nhập: email không có tài khoản hoặc chưa xác minh nhận phản hồi y hệt nhưng không có email', async () => {
      const services = createIdentityServices();
      await register(services);
      const sentBefore = services.email.sent.length;
      const expected = { resendAfterSeconds: 60, expiresInSeconds: 300 };
      expect(await services.emailAuth.sendOtp('LOGIN', 'khong-ton-tai@example.test', CLIENT)).toEqual(expected);
      services.clock.advanceMinutes(1);
      expect(await services.emailAuth.sendOtp('LOGIN', EMAIL, CLIENT)).toEqual(expected);
      expect(services.email.sent).toHaveLength(sentBefore);
    });

    it('tài khoản bị khóa bởi quản trị: mã đăng nhập không được gửi', async () => {
      const services = createIdentityServices();
      await registerVerified(services);
      const user = await services.users.findByNormalizedEmail(NORMALIZED_EMAIL);
      services.store.setStatus(user!.id, 'SUSPENDED');
      const sentBefore = services.email.sent.length;
      services.clock.advanceMinutes(1);
      await services.emailAuth.sendOtp('LOGIN', EMAIL, CLIENT);
      expect(services.email.sent).toHaveLength(sentBefore);
    });
  });

  describe('quên mật khẩu', () => {
    it('mã email → mật khẩu mới: thu hồi mọi phiên, gửi email báo đổi mật khẩu; mật khẩu cũ hết hiệu lực', async () => {
      const services = createIdentityServices();
      const first = await registerVerified(services);
      services.clock.advanceMinutes(1);
      await services.emailAuth.sendOtp('RESET_PASSWORD', EMAIL, CLIENT);
      await services.emailAuth.resetPassword(EMAIL, services.email.lastCodeFor(NORMALIZED_EMAIL, 'RESET_PASSWORD'), NEW_PASSWORD, CLIENT);

      expect((await failure(services.sessionService.refresh(first.refreshToken, CLIENT))).code).toBe('AUTH_SESSION_REVOKED');
      expect((await failure(services.login.login({ identifier: EMAIL, password: PASSWORD }, CLIENT))).code).toBe('AUTH_INVALID_CREDENTIALS');
      await expect(services.login.login({ identifier: EMAIL, password: NEW_PASSWORD }, CLIENT)).resolves.toBeDefined();
      expect(services.email.typesSentTo(NORMALIZED_EMAIL)).toContain('PASSWORD_CHANGED');
      const changedMail = services.email.sent.find((mail) => mail.type === 'PASSWORD_CHANGED');
      expect(JSON.stringify(changedMail)).not.toContain(NEW_PASSWORD);
    });

    it('không tiết lộ tài khoản: email lạ nhận cùng phản hồi, không có email, mã nào cũng sai', async () => {
      const services = createIdentityServices();
      expect(await services.emailAuth.sendOtp('RESET_PASSWORD', 'la@example.test', CLIENT)).toEqual({
        resendAfterSeconds: 60,
        expiresInSeconds: 300,
      });
      expect(services.email.sent).toHaveLength(0);
      expect((await failure(services.emailAuth.resetPassword('la@example.test', '123456', NEW_PASSWORD, CLIENT))).code).toBe('OTP_INVALID');
    });

    it('mã đặt lại mật khẩu không dùng được để đăng nhập', async () => {
      const services = createIdentityServices();
      await registerVerified(services);
      services.clock.advanceMinutes(1);
      await services.emailAuth.sendOtp('RESET_PASSWORD', EMAIL, CLIENT);
      const code = services.email.lastCodeFor(NORMALIZED_EMAIL, 'RESET_PASSWORD');
      expect((await failure(services.emailAuth.loginWithOtp({ email: EMAIL, code, remember: false }, CLIENT))).code).toBe('OTP_INVALID');
    });
  });

  describe('rà soát bảo mật', () => {
    it('số liên hệ chưa xác minh của tài khoản đăng ký bằng email KHÔNG nhận được mã SMS đăng nhập / đặt lại mật khẩu', async () => {
      const services = createIdentityServices();
      await registerVerified(services);
      services.clock.advanceMinutes(2);
      for (const purpose of ['LOGIN', 'RESET_PASSWORD'] as const) {
        // Phản hồi giống số không có tài khoản, không gửi SMS.
        await expect(services.phoneAuth.sendOtp(purpose, PHONE, CLIENT)).resolves.toBeDefined();
        services.clock.advanceMinutes(2);
      }
      expect(services.sms.sent).toHaveLength(0);
    });

    it('email mã đăng ký không chứa họ tên do người đăng ký tự nhập (địa chỉ chưa xác minh)', async () => {
      const services = createIdentityServices();
      await services.emailAuth.register(
        { fullName: 'Nguyễn Thị B', email: EMAIL, phone: PHONE, password: PASSWORD },
        CLIENT,
      );
      const sent = services.email.sent.at(-1);
      expect(sent).toMatchObject({ type: 'OTP', purpose: 'REGISTER', recipientName: null });
    });

    it('đổi email: cần mật khẩu, mã gửi tới email MỚI; email chỉ đổi khi nhập đúng mã; báo về email cũ', async () => {
      const services = createIdentityServices();
      await registerVerified(services);
      const user = (await services.users.findByNormalizedEmail(NORMALIZED_EMAIL))!;
      // PATCH không gắn được email mới (tài khoản chỉ có email này là định danh đã xác minh).
      expect((await failure(services.account.updateProfile(user, { email: 'moi@example.test' }, CLIENT))).code).toBe(
        'PROFILE_EMAIL_CHANGE_NEEDS_CODE',
      );
      expect((await failure(services.account.updateProfile(user, { email: null }, CLIENT))).code).toBe('PROFILE_EMAIL_REQUIRED');
      // Đổi họ tên hoặc gửi lại đúng email hiện tại thì không cần gì thêm.
      await services.account.updateProfile(user, { fullName: 'Tên mới', email: EMAIL }, CLIENT);

      services.clock.advanceMinutes(2);
      expect((await failure(services.account.requestEmailChange(user, 'moi@example.test', 'sai mat khau 123', CLIENT))).code).toBe(
        'AUTH_CURRENT_PASSWORD_INVALID',
      );
      await services.account.requestEmailChange(user, 'Moi@Example.test', PASSWORD, CLIENT);
      // Chưa nhập mã: email chưa đổi, vẫn đăng nhập bằng email cũ.
      expect((await services.users.findById(user.id))?.normalizedEmail).toBe(NORMALIZED_EMAIL);
      const code = services.email.lastCodeFor('moi@example.test', 'VERIFY_EMAIL');
      expect((await failure(services.account.confirmEmailChange(user, 'khac@example.test', code, CLIENT))).code).toBe('OTP_INVALID');

      const profile = await services.account.confirmEmailChange(user, 'Moi@Example.test', code, CLIENT);
      expect(profile).toMatchObject({ email: 'Moi@Example.test' });
      expect(profile.emailVerifiedAt).not.toBeNull();
      expect(services.email.typesSentTo(NORMALIZED_EMAIL)).toContain('EMAIL_CHANGED');
      // Mã dùng một lần.
      expect((await failure(services.account.confirmEmailChange(user, 'moi@example.test', code, CLIENT))).code).toBe('OTP_INVALID');
      expect((await failure(services.login.login({ identifier: EMAIL, password: PASSWORD }, CLIENT))).code).toBe('AUTH_INVALID_CREDENTIALS');
      await expect(services.login.login({ identifier: 'moi@example.test', password: PASSWORD }, CLIENT)).resolves.toBeDefined();
    });

    it('đổi sang email đã xác minh ở tài khoản khác: cùng phản hồi nhưng không gửi mã; mã của người khác không dùng được', async () => {
      const services = createIdentityServices();
      await registerVerified(services);
      services.clock.advanceMinutes(2);
      await register(services, { email: 'b@example.test', phone: '0987 654 321' });
      await services.emailAuth.verifyRegistration('b@example.test', services.email.lastCodeFor('b@example.test', 'REGISTER'), PASSWORD, CLIENT);
      const b = (await services.users.findByNormalizedEmail('b@example.test'))!;
      services.clock.advanceMinutes(2);
      const sentBefore = services.email.sent.length;
      await expect(services.account.requestEmailChange(b, EMAIL, PASSWORD, CLIENT)).resolves.toEqual({
        resendAfterSeconds: 60,
        expiresInSeconds: 300,
      });
      expect(services.email.sent).toHaveLength(sentBefore);
    });

    it('hai tài khoản cùng xin đổi sang một email: chỉ người nhập đúng mã của mình mới nhận email', async () => {
      const services = createIdentityServices();
      const a = (await registerVerifiedPhoneMember(services)).user;
      const b = (await registerVerifiedPhoneMember(services, '0987 654 321', '+84987654321')).user;
      services.clock.advanceMinutes(2);
      await services.account.requestEmailChange(a, 'chung@example.test', PASSWORD, CLIENT);
      const codeForA = services.email.lastCodeFor('chung@example.test', 'VERIFY_EMAIL');
      services.clock.advanceMinutes(2);
      await services.account.requestEmailChange(b, 'chung@example.test', PASSWORD, CLIENT);
      // Mã mới vô hiệu mã cũ cùng email; b không dùng được mã gửi cho a và ngược lại.
      expect((await failure(services.account.confirmEmailChange(b, 'chung@example.test', codeForA, CLIENT))).code).toBe('OTP_INVALID');
      const codeForB = services.email.lastCodeFor('chung@example.test', 'VERIFY_EMAIL');
      expect((await failure(services.account.confirmEmailChange(a, 'chung@example.test', codeForB, CLIENT))).code).toBe('OTP_INVALID');
      await services.account.confirmEmailChange(b, 'chung@example.test', services.email.lastCodeFor('chung@example.test', 'VERIFY_EMAIL'), CLIENT);
      expect((await services.users.findByNormalizedEmail('chung@example.test'))?.id).toBe(b.id);
    });
  });

  describe('tài khoản cũ (đăng ký bằng số điện thoại)', () => {
    it('thêm email bằng mã gửi tới email; sau đó đăng nhập bằng mã email được', async () => {
      const services = createIdentityServices();
      const { user } = await registerVerifiedPhoneMember(services);
      services.clock.advanceMinutes(1);
      await services.account.requestEmailChange(user, EMAIL, PASSWORD, CLIENT);
      // Chưa nhập mã: email chưa gắn, chưa dùng được để nhận mã đăng nhập.
      expect((await services.users.findById(user.id))?.normalizedEmail).toBeNull();
      const profile = await services.account.confirmEmailChange(user, EMAIL, services.email.lastCodeFor(NORMALIZED_EMAIL, 'VERIFY_EMAIL'), CLIENT);
      expect(profile.emailVerifiedAt).not.toBeNull();
      expect(profile.phoneVerifiedAt).not.toBeNull();

      services.clock.advanceMinutes(2);
      await services.emailAuth.sendOtp('LOGIN', EMAIL, CLIENT);
      await expect(
        services.emailAuth.loginWithOtp({ email: EMAIL, code: services.email.lastCodeFor(NORMALIZED_EMAIL, 'LOGIN'), remember: true }, CLIENT),
      ).resolves.toBeDefined();
    });

    it('email cũ chưa xác minh (dữ liệu trước đây) vẫn xác minh được bằng /me/email/otp', async () => {
      const services = createIdentityServices();
      await services.phoneAuth.register({ fullName: 'Cũ', phone: PHONE, password: PASSWORD, email: EMAIL }, CLIENT);
      await services.phoneAuth.verifyRegistration(PHONE, services.sms.lastCodeFor(NORMALIZED_PHONE, 'REGISTER'), PASSWORD, CLIENT);
      const user = (await services.users.findByNormalizedPhone(NORMALIZED_PHONE))!;
      services.clock.advanceMinutes(1);
      await services.emailAuth.sendOtp('LOGIN', EMAIL, CLIENT);
      expect(services.email.sent).toHaveLength(0); // email chưa xác minh: không nhận mã đăng nhập
      services.clock.advanceMinutes(1);
      await services.account.requestEmailVerification(user, CLIENT);
      const profile = await services.account.confirmEmailVerification(user, services.email.lastCodeFor(NORMALIZED_EMAIL, 'VERIFY_EMAIL'), CLIENT);
      expect(profile.emailVerifiedAt).not.toBeNull();
    });

    it('không có email hoặc email đã xác minh: báo lỗi rõ ràng', async () => {
      const services = createIdentityServices();
      const { user } = await registerVerifiedPhoneMember(services);
      expect((await failure(services.account.requestEmailVerification(user, CLIENT))).code).toBe('PROFILE_EMAIL_NOT_SET');

      const other = createIdentityServices();
      await registerVerified(other);
      const verified = (await other.users.findByNormalizedEmail(NORMALIZED_EMAIL))!;
      expect((await failure(other.account.requestEmailVerification(verified, CLIENT))).code).toBe('PROFILE_EMAIL_ALREADY_VERIFIED');
    });

    it('đổi mật khẩu trong hồ sơ gửi email thông báo khi email đã xác minh', async () => {
      const services = createIdentityServices();
      const tokens = await registerVerified(services);
      const user = (await services.users.findByNormalizedEmail(NORMALIZED_EMAIL))!;
      await services.account.changePassword(user, tokens.sessionId, PASSWORD, NEW_PASSWORD, CLIENT);
      expect(services.email.typesSentTo(NORMALIZED_EMAIL)).toContain('PASSWORD_CHANGED');
    });

    it('gửi email thông báo lỗi không làm hỏng việc đổi mật khẩu', async () => {
      const services = createIdentityServices();
      const tokens = await registerVerified(services);
      const user = (await services.users.findByNormalizedEmail(NORMALIZED_EMAIL))!;
      services.email.failWith = new AuthError('EMAIL_DELIVERY_FAILED');
      await expect(services.account.changePassword(user, tokens.sessionId, PASSWORD, NEW_PASSWORD, CLIENT)).resolves.toBeUndefined();
      await expect(services.login.login({ identifier: EMAIL, password: NEW_PASSWORD }, CLIENT)).resolves.toBeDefined();
    });
  });
});
