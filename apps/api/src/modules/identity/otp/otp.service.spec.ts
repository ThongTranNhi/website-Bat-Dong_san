import { createIdentityFakes } from '../../../../test/support/identity-fakes.js';
import { createTestConfig } from '../../../../test/test-config.js';
import type { AppConfig } from '../../../config/env.js';
import { EmailQuota } from '../email/email-quota.js';
import { QuotaGuardedEmailSender } from '../email/quota-guarded-email-sender.js';
import { AuthError } from '../shared/auth-error.js';
import { OtpService } from './otp.service.js';

const PHONE = '+84912345678';
const USER_ID = '00000000-0000-4000-8000-000000000001';

const EMAIL = 'member@example.test';

function setup(configOverrides: Partial<AppConfig> = {}) {
  const fakes = createIdentityFakes();
  const config = createTestConfig(configOverrides);
  const quota = new EmailQuota(fakes.emailDeliveries, fakes.clock, config);
  const otp = new OtpService(fakes.otpChallenges, fakes.sms, new QuotaGuardedEmailSender(fakes.email, quota), quota, fakes.clock, config);
  const issue = (deliver: 'OTP' | null = 'OTP', userId: string | null = USER_ID) =>
    otp.issue({ purpose: 'LOGIN', phone: PHONE, userId, deliver, ipAddress: '127.0.0.1' });
  const issueEmail = (userId: string | null = USER_ID, email = EMAIL, ipAddress: string | null = '203.0.113.7') =>
    otp.issueEmail({ purpose: 'LOGIN', email, userId, recipientName: 'Thành viên', ipAddress });
  return { ...fakes, config, otp, issue, issueEmail };
}

async function errorCode(promise: Promise<unknown>): Promise<string | undefined> {
  const error = await promise.catch((caught: unknown) => caught);
  return error instanceof AuthError ? error.code : undefined;
}

describe('OtpService', () => {
  it('tạo mã 6 chữ số, chỉ lưu HMAC, xác minh đúng một lần', async () => {
    const { otp, issue, sms, store } = setup();
    expect(await issue()).toEqual({ resendAfterSeconds: 60, expiresInSeconds: 300 });

    const code = sms.lastCodeFor(PHONE, 'LOGIN');
    expect(code).toMatch(/^\d{6}$/);
    const [stored] = [...store.otpChallenges.values()];
    expect(stored.codeHash).toMatch(/^[0-9a-f]{64}$/);
    expect(stored.codeHash).not.toContain(code);

    expect(await otp.verify('LOGIN', PHONE, code)).toBe(USER_ID);
    expect(await errorCode(otp.verify('LOGIN', PHONE, code))).toBe('OTP_INVALID');
  });

  it('mã của mục đích khác hoặc đã hết hạn không dùng được', async () => {
    const { otp, issue, sms, clock } = setup();
    await issue();
    const code = sms.lastCodeFor(PHONE);
    expect(await errorCode(otp.verify('RESET_PASSWORD', PHONE, code))).toBe('OTP_INVALID');
    clock.advanceMinutes(6);
    expect(await errorCode(otp.verify('LOGIN', PHONE, code))).toBe('OTP_INVALID');
  });

  it('chờ 60 giây giữa hai lần gửi và tối đa 5 mã mỗi giờ', async () => {
    const { issue, clock } = setup();
    await issue();
    const tooSoon = await issue().catch((caught: unknown) => caught);
    expect((tooSoon as AuthError).code).toBe('OTP_RESEND_TOO_SOON');
    expect((tooSoon as AuthError).getResponse()).toMatchObject({ details: ['retryAfterSeconds=60'] });

    for (let sent = 1; sent < 5; sent += 1) {
      clock.advanceMinutes(1);
      await issue();
    }
    clock.advanceMinutes(1);
    expect(await errorCode(issue())).toBe('OTP_RATE_LIMITED');
    clock.advanceMinutes(60);
    await expect(issue()).resolves.toBeDefined();
  });

  it('nhập sai 5 lần thì mã bị hủy, kể cả khi sau đó nhập đúng', async () => {
    const { otp, issue, sms } = setup();
    await issue();
    const code = sms.lastCodeFor(PHONE);
    const wrong = code === '000000' ? '111111' : '000000';
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect(await errorCode(otp.verify('LOGIN', PHONE, wrong))).toBe('OTP_INVALID');
    }
    expect(await errorCode(otp.verify('LOGIN', PHONE, code))).toBe('OTP_INVALID');
  });

  it('nhiều request song song không thử được quá 5 mã cho một lần gửi', async () => {
    const { otp, issue, sms, store } = setup();
    await issue();
    const code = sms.lastCodeFor(PHONE);
    const wrong = (offset: number) => ((Number(code) + offset) % 1_000_000).toString().padStart(6, '0');
    // 20 mã sai cùng lúc, mã đúng gửi sau cùng: mọi request đều đã đọc mã trước khi lần sai nào được ghi.
    const guesses = [...Array.from({ length: 20 }, (_, index) => wrong(index + 1)), code];
    const results = await Promise.all(guesses.map((guess) => errorCode(otp.verify('LOGIN', PHONE, guess))));

    expect(results.every((result) => result === 'OTP_INVALID')).toBe(true);
    const [stored] = [...store.otpChallenges.values()];
    expect(stored.attempts).toBe(5);
    expect(stored.invalidatedAt).not.toBeNull();
    expect(stored.consumedAt).toBeNull();
  });

  it('nhập đúng ở lượt thứ 5 vẫn được chấp nhận', async () => {
    const { otp, issue, sms } = setup();
    await issue();
    const code = sms.lastCodeFor(PHONE);
    const wrong = code === '000000' ? '111111' : '000000';
    for (let attempt = 0; attempt < 4; attempt += 1) {
      expect(await errorCode(otp.verify('LOGIN', PHONE, wrong))).toBe('OTP_INVALID');
    }
    expect(await otp.verify('LOGIN', PHONE, code)).toBe(USER_ID);
  });

  it('mã mới làm mã cũ mất hiệu lực', async () => {
    const { otp, issue, sms, clock } = setup();
    await issue();
    const first = sms.lastCodeFor(PHONE);
    clock.advanceMinutes(1);
    await issue();
    const second = sms.lastCodeFor(PHONE);
    if (first !== second) expect(await errorCode(otp.verify('LOGIN', PHONE, first))).toBe('OTP_INVALID');
    expect(await otp.verify('LOGIN', PHONE, second)).toBe(USER_ID);
  });

  it('mã giả (số không có tài khoản): không gửi SMS, cùng phản hồi, không bao giờ xác minh được', async () => {
    const { otp, issue, sms, store } = setup();
    expect(await issue(null, null)).toEqual({ resendAfterSeconds: 60, expiresInSeconds: 300 });
    expect(sms.sent).toHaveLength(0);
    expect(store.otpChallenges.size).toBe(1);
    expect(await errorCode(otp.verify('LOGIN', PHONE, '123456'))).toBe('OTP_INVALID');
  });

  it('SMS_PROVIDER=none: từ chối mọi yêu cầu (fail closed), không tạo mã', async () => {
    const { issue, store } = setup({ sms: { provider: 'none' } });
    expect(await errorCode(issue())).toBe('OTP_DELIVERY_UNAVAILABLE');
    expect(await errorCode(issue(null, null))).toBe('OTP_DELIVERY_UNAVAILABLE');
    expect(store.otpChallenges.size).toBe(0);
  });
});

describe('OtpService – email', () => {
  it('5 yêu cầu mã ĐỒNG THỜI cho cùng email: chỉ 1 mã được tạo và gửi, còn lại OTP_RESEND_TOO_SOON', async () => {
    const { issueEmail, email, store } = setup();
    const results = await Promise.all(Array.from({ length: 5 }, () => errorCode(issueEmail())));
    expect(results.filter((code) => code === undefined)).toHaveLength(1);
    expect(results.filter((code) => code === 'OTP_RESEND_TOO_SOON')).toHaveLength(4);
    expect(store.otpChallenges.size).toBe(1);
    expect(email.sent).toHaveLength(1);
  });

  it('gửi mã qua email, chỉ lưu HMAC, kiểm tra đúng một lần; không trả mã trong phản hồi', async () => {
    const { otp, issueEmail, email, store, sms } = setup();
    const issued = await issueEmail();
    expect(issued).toEqual({ resendAfterSeconds: 60, expiresInSeconds: 300 });
    expect(JSON.stringify(issued)).not.toMatch(/\d{6}/);
    expect(sms.sent).toHaveLength(0);

    const code = email.lastCodeFor(EMAIL, 'LOGIN');
    expect(code).toMatch(/^\d{6}$/);
    const [stored] = [...store.otpChallenges.values()];
    expect(stored).toMatchObject({ email: EMAIL, phone: null });
    expect(stored.codeHash).not.toContain(code);
    expect(await otp.verifyEmail('LOGIN', EMAIL, code)).toBe(USER_ID);
    expect(await errorCode(otp.verifyEmail('LOGIN', EMAIL, code))).toBe('OTP_INVALID');
  });

  it('mã email không dùng được cho mục đích khác, email khác hoặc sau 5 phút', async () => {
    const { otp, issueEmail, email, clock } = setup();
    await issueEmail();
    const code = email.lastCodeFor(EMAIL);
    expect(await errorCode(otp.verifyEmail('RESET_PASSWORD', EMAIL, code))).toBe('OTP_INVALID');
    expect(await errorCode(otp.verifyEmail('LOGIN', 'other@example.test', code))).toBe('OTP_INVALID');
    clock.advanceMinutes(6);
    expect(await errorCode(otp.verifyEmail('LOGIN', EMAIL, code))).toBe('OTP_INVALID');
  });

  it('mã giả (email không có tài khoản): không gửi email, phản hồi y hệt', async () => {
    const { issueEmail, email } = setup();
    expect(await issueEmail(null)).toEqual({ resendAfterSeconds: 60, expiresInSeconds: 300 });
    expect(email.sent).toHaveLength(0);
  });

  it('chờ 60 giây giữa hai lần gửi, tối đa 5 mã mỗi giờ cho một email', async () => {
    const { issueEmail, clock } = setup();
    await issueEmail();
    expect(await errorCode(issueEmail())).toBe('OTP_RESEND_TOO_SOON');
    for (let sent = 1; sent < 5; sent += 1) {
      clock.advanceMinutes(1);
      await issueEmail();
    }
    clock.advanceMinutes(1);
    expect(await errorCode(issueEmail())).toBe('OTP_RATE_LIMITED');
  });

  it('giới hạn theo IP: tối đa maxPerIpPerHour mã mỗi giờ, dù mỗi lần một email khác', async () => {
    const { issueEmail, config } = setup();
    for (let index = 0; index < config.auth.otp.maxPerIpPerHour; index += 1) {
      await issueEmail(null, `user${index}@example.test`);
    }
    expect(await errorCode(issueEmail(null, 'another@example.test'))).toBe('OTP_RATE_LIMITED');
    // IP khác không bị ảnh hưởng.
    await expect(issueEmail(null, 'another@example.test', '10.0.0.2')).resolves.toBeDefined();
  });

  it('production: IP loopback vẫn bị giới hạn theo IP (không miễn)', async () => {
    const base = createTestConfig();
    // Production chỉ gửi qua nhà cung cấp thật (ở đây là fake thay cho Resend).
    const { issueEmail, config } = setup({ nodeEnv: 'production', email: { ...base.email, provider: 'resend' as const } });
    for (let index = 0; index < config.auth.otp.maxPerIpPerHour; index += 1) {
      await issueEmail(null, `user${index}@example.test`, '127.0.0.1');
    }
    expect(await errorCode(issueEmail(null, 'another@example.test', '127.0.0.1'))).toBe('OTP_RATE_LIMITED');
  });

  it('ngoài production: IP loopback (Next.js rewrite khi phát triển) không bị giới hạn theo IP', async () => {
    const { issueEmail, config } = setup();
    for (let index = 0; index <= config.auth.otp.maxPerIpPerHour; index += 1) {
      await issueEmail(null, `user${index}@example.test`, index % 2 ? '::1' : '127.0.0.1');
    }
  });

  it('giới hạn theo tài khoản: tối đa maxPerUserPerHour mã mỗi giờ trên mọi email / kênh', async () => {
    const { issueEmail, config } = setup();
    for (let index = 0; index < config.auth.otp.maxPerUserPerHour; index += 1) {
      await issueEmail(USER_ID, `addr${index}@example.test`, `10.0.1.${index}`);
    }
    expect(await errorCode(issueEmail(USER_ID, 'last@example.test', '10.0.2.1'))).toBe('OTP_RATE_LIMITED');
  });

  it('nhà cung cấp gửi lỗi: báo lỗi; mã cũ vẫn dùng được; mã lỗi bị vô hiệu nhưng vẫn tính thời gian chờ', async () => {
    const { issueEmail, otp, email, store, emailDeliveries, clock } = setup();
    await issueEmail();
    const oldCode = email.lastCodeFor(EMAIL, 'LOGIN');
    clock.advanceSeconds(61);
    email.failWith = new AuthError('EMAIL_DELIVERY_FAILED');
    expect(await errorCode(issueEmail())).toBe('EMAIL_DELIVERY_FAILED');
    expect([...store.otpChallenges.values()].filter((challenge) => !challenge.invalidatedAt)).toHaveLength(1);
    expect(emailDeliveries.entries.map((entry) => entry.status)).toEqual(['SENT', 'FAILED']);
    // Không gọi lại nhà cung cấp liên tục khi họ đang lỗi.
    email.failWith = null;
    expect(await errorCode(issueEmail())).toBe('OTP_RESEND_TOO_SOON');
    // Mã gửi được trước đó vẫn đăng nhập được.
    await expect(otp.verifyEmail('LOGIN', EMAIL, oldCode)).resolves.toBe(USER_ID);

    clock.advanceSeconds(61);
    await expect(issueEmail()).resolves.toBeDefined();
    expect(emailDeliveries.entries.map((entry) => entry.status)).toEqual(['SENT', 'FAILED', 'SENT']);
  });

  it('hết hạn mức: email luồng cũ (không gửi thật) vẫn trả SKIPPED, không báo lỗi khác với email không có tài khoản', async () => {
    const { emailDeliveries, clock, config } = setup();
    const quota = new EmailQuota(emailDeliveries, clock, config);
    const fakes = createIdentityFakes();
    const sender = new QuotaGuardedEmailSender(fakes.email, quota);
    for (let index = 0; index < config.email.dailyLimit; index += 1) {
      emailDeliveries.entries.push({ type: 'OTP_LOGIN', status: 'SENT', providerMessageId: null, at: clock.now() });
    }
    for (const email of [
      { type: 'PASSWORD_RESET', to: EMAIL, token: 't' },
      { type: 'EMAIL_VERIFICATION', to: EMAIL, token: 't' },
      { type: 'ACCOUNT_ALREADY_EXISTS', to: EMAIL },
    ] as const) {
      await expect(sender.send(email)).resolves.toEqual({ status: 'SKIPPED' });
    }
    expect(fakes.email.sent).toHaveLength(0);
    expect(
      await errorCode(sender.send({ type: 'WELCOME', to: EMAIL, recipientName: null })),
    ).toBe('EMAIL_QUOTA_EXCEEDED');
  });

  it('mã gửi cho tài khoản khác (forUserId): sai và KHÔNG tiêu thụ / tính lượt trên mã của chủ tài khoản', async () => {
    const { issueEmail, otp, email, store } = setup();
    await issueEmail();
    const code = email.lastCodeFor(EMAIL, 'LOGIN');
    expect(await errorCode(otp.verifyEmail('LOGIN', EMAIL, code, 'other-user'))).toBe('OTP_INVALID');
    expect([...store.otpChallenges.values()][0]?.attempts).toBe(0);
    await expect(otp.verifyEmail('LOGIN', EMAIL, code, USER_ID)).resolves.toBe(USER_ID);
  });

  it('người khác yêu cầu mã tới cùng email không vô hiệu / che mất mã của chủ tài khoản', async () => {
    const { otp, email, clock } = setup();
    const ATTACKER = '00000000-0000-4000-8000-0000000000aa';
    const request = { purpose: 'VERIFY_EMAIL', email: EMAIL, recipientName: null, ipAddress: null } as const;
    await otp.issueEmail({ ...request, userId: USER_ID });
    const ownerCode = email.lastCodeFor(EMAIL, 'VERIFY_EMAIL');
    clock.advanceSeconds(61);
    await otp.issueEmail({ ...request, userId: ATTACKER });
    await expect(otp.verifyEmail('VERIFY_EMAIL', EMAIL, ownerCode, USER_ID)).resolves.toBe(USER_ID);
  });

  describe('gửi nền cho LOGIN / RESET_PASSWORD / đổi email (chống dò tài khoản)', () => {
    function background() {
      const base = createTestConfig();
      return setup({ auth: { ...base.auth, otp: { ...base.auth.otp, backgroundEmailForAnonymous: true } } });
    }

    it('nhà cung cấp lỗi: email có tài khoản vẫn nhận 202 y hệt email lạ (không lộ qua lỗi 503)', async () => {
      const { otp, email, store } = background();
      email.failWith = new AuthError('EMAIL_DELIVERY_FAILED');
      const known = await otp.issueEmail({ purpose: 'LOGIN', email: EMAIL, userId: USER_ID, recipientName: null, ipAddress: null });
      const unknown = await otp.issueEmail({ purpose: 'LOGIN', email: 'nobody@example.test', userId: null, recipientName: null, ipAddress: null });
      expect(known).toEqual(unknown);
      await otp.whenIdle();
      // Mã gửi lỗi bị vô hiệu (không dùng được), vẫn tính thời gian chờ.
      const knownChallenge = [...store.otpChallenges.values()].find((challenge) => challenge.email === EMAIL);
      expect(knownChallenge?.invalidatedAt).not.toBeNull();
    });

    it('gửi được: mã tới hộp thư sau khi phản hồi; đăng nhập bằng mã được', async () => {
      const { otp, email } = background();
      await otp.issueEmail({ purpose: 'RESET_PASSWORD', email: EMAIL, userId: USER_ID, recipientName: null, ipAddress: null });
      await otp.whenIdle();
      await expect(otp.verifyEmail('RESET_PASSWORD', EMAIL, email.lastCodeFor(EMAIL, 'RESET_PASSWORD'))).resolves.toBe(USER_ID);
    });

    it('đổi sang email khác (conceal): email đủ điều kiện và email đã thuộc tài khoản khác nhận phản hồi y hệt', async () => {
      const { otp, email } = background();
      email.failWith = new AuthError('EMAIL_DELIVERY_FAILED');
      const request = { purpose: 'VERIFY_EMAIL', recipientName: null, ipAddress: null, conceal: true } as const;
      const eligible = await otp.issueEmail({ ...request, email: EMAIL, userId: USER_ID });
      const taken = await otp.issueEmail({ ...request, email: 'taken@example.test', userId: null });
      expect(eligible).toEqual(taken);
      await otp.whenIdle();
    });

    it('REGISTER và xác minh email của chính mình vẫn gửi tuần tự và báo lỗi (người dùng cần biết để gửi lại)', async () => {
      const { otp, email } = background();
      email.failWith = new AuthError('EMAIL_DELIVERY_FAILED');
      expect(
        await errorCode(otp.issueEmail({ purpose: 'REGISTER', email: EMAIL, userId: USER_ID, recipientName: null, ipAddress: null })),
      ).toBe('EMAIL_DELIVERY_FAILED');
      expect(
        await errorCode(otp.issueEmail({ purpose: 'VERIFY_EMAIL', email: 'own@example.test', userId: USER_ID, recipientName: null, ipAddress: null })),
      ).toBe('EMAIL_DELIVERY_FAILED');
    });
  });

  it('EMAIL_PROVIDER=none hoặc log ở production: từ chối mọi yêu cầu như nhau, không tạo mã', async () => {
    const base = createTestConfig();
    for (const overrides of [
      { email: { ...base.email, provider: 'none' as const } },
      { nodeEnv: 'production' as const, email: { ...base.email, provider: 'log' as const } },
    ]) {
      const { issueEmail, store } = setup(overrides);
      expect(await errorCode(issueEmail())).toBe('EMAIL_DELIVERY_UNAVAILABLE');
      expect(await errorCode(issueEmail(null))).toBe('EMAIL_DELIVERY_UNAVAILABLE');
      expect(store.otpChallenges.size).toBe(0);
    }
  });

  it('hết hạn mức ngày: từ chối cả yêu cầu thật lẫn mã giả, không gọi nhà cung cấp; sang ngày mới thì gửi lại được', async () => {
    const base = createTestConfig();
    const { issueEmail, email, clock, emailDeliveries } = setup({ email: { ...base.email, dailyLimit: 2, monthlyLimit: 100 } });
    await issueEmail(USER_ID, 'a@example.test');
    await issueEmail(USER_ID, 'b@example.test');
    expect(await errorCode(issueEmail(USER_ID, 'c@example.test'))).toBe('EMAIL_QUOTA_EXCEEDED');
    expect(await errorCode(issueEmail(null, 'd@example.test'))).toBe('EMAIL_QUOTA_EXCEEDED');
    expect(email.sent).toHaveLength(2);
    expect(emailDeliveries.entries.filter((entry) => entry.status === 'SENT')).toHaveLength(2);

    clock.advanceDays(1);
    await expect(issueEmail(USER_ID, 'c@example.test')).resolves.toBeDefined();
  });

  it('hết hạn mức tháng thì dừng tới tháng sau', async () => {
    const base = createTestConfig();
    const { issueEmail, clock } = setup({ email: { ...base.email, dailyLimit: 1, monthlyLimit: 1 } });
    await issueEmail(USER_ID, 'a@example.test');
    clock.advanceDays(1);
    expect(await errorCode(issueEmail(USER_ID, 'b@example.test'))).toBe('EMAIL_QUOTA_EXCEEDED');
    clock.advanceDays(31);
    await expect(issueEmail(USER_ID, 'b@example.test')).resolves.toBeDefined();
  });

  it('mã SMS và mã email độc lập: cùng mục đích nhưng khác kênh không vô hiệu nhau', async () => {
    const { otp, issue, issueEmail, sms, email } = setup();
    await issue();
    await issueEmail();
    expect(await otp.verify('LOGIN', PHONE, sms.lastCodeFor(PHONE))).toBe(USER_ID);
    expect(await otp.verifyEmail('LOGIN', EMAIL, email.lastCodeFor(EMAIL))).toBe(USER_ID);
  });
});
