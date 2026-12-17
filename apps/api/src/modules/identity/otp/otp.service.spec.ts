import { createIdentityFakes } from '../../../../test/support/identity-fakes.js';
import { createTestConfig } from '../../../../test/test-config.js';
import { AuthError } from '../shared/auth-error.js';
import { OtpService } from './otp.service.js';

const PHONE = '+84912345678';
const USER_ID = '00000000-0000-4000-8000-000000000001';

function setup(configOverrides = {}) {
  const fakes = createIdentityFakes();
  const config = createTestConfig(configOverrides);
  const otp = new OtpService(fakes.otpChallenges, fakes.sms, fakes.clock, config);
  const issue = (deliver: 'OTP' | null = 'OTP', userId: string | null = USER_ID) =>
    otp.issue({ purpose: 'LOGIN', phone: PHONE, userId, deliver, ipAddress: '127.0.0.1' });
  return { ...fakes, config, otp, issue };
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
