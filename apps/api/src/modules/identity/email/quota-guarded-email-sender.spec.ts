import { createIdentityFakes } from '../../../../test/support/identity-fakes.js';
import { createTestConfig } from '../../../../test/test-config.js';
import { AuthError } from '../shared/auth-error.js';
import type { AuthEmail } from '../shared/email-sender.js';
import { EmailQuota } from './email-quota.js';
import { QuotaGuardedEmailSender } from './quota-guarded-email-sender.js';

const WELCOME: AuthEmail = { type: 'WELCOME', to: 'a@example.test', recipientName: null };

function setup(dailyLimit: number, monthlyLimit = 2900) {
  const fakes = createIdentityFakes();
  const base = createTestConfig();
  const config = createTestConfig({ email: { ...base.email, dailyLimit, monthlyLimit } });
  const sender = new QuotaGuardedEmailSender(fakes.email, new EmailQuota(fakes.emailDeliveries, fakes.clock, config));
  return { ...fakes, sender };
}

const statuses = (entries: { status: string }[]) => entries.map((entry) => entry.status).sort();

describe('QuotaGuardedEmailSender – hạn mức', () => {
  it('10 email gửi ĐỒNG THỜI với hạn mức ngày 3: đúng 3 email tới nhà cung cấp, 7 bị từ chối EMAIL_QUOTA_EXCEEDED', async () => {
    const { sender, email, emailDeliveries } = setup(3);
    const results = await Promise.allSettled(Array.from({ length: 10 }, () => sender.send(WELCOME)));
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(3);
    const rejected = results.filter((result): result is PromiseRejectedResult => result.status === 'rejected');
    expect(rejected.map((result) => (result.reason as AuthError).code)).toEqual(Array(7).fill('EMAIL_QUOTA_EXCEEDED'));
    expect(email.sent).toHaveLength(3);
    expect(statuses(emailDeliveries.entries)).toEqual([...Array(3).fill('SENT'), ...Array(7).fill('SKIPPED_QUOTA')].sort((a, b) => a.localeCompare(b)));
  });

  it('hạn mức tháng cũng chặn (đếm từ ngày 1 UTC)', async () => {
    const { sender, emailDeliveries, clock } = setup(100, 2);
    emailDeliveries.entries.push({ type: 'OTP_LOGIN', status: 'SENT', providerMessageId: null, at: new Date(clock.now().getTime() - 3 * 86_400_000) });
    await sender.send(WELCOME);
    await expect(sender.send(WELCOME)).rejects.toMatchObject({ code: 'EMAIL_QUOTA_EXCEEDED' });
  });

  it('nhà cung cấp lỗi: chỗ đã giữ chuyển thành FAILED và không tính vào hạn mức', async () => {
    const { sender, email, emailDeliveries } = setup(1);
    email.failWith = new AuthError('EMAIL_DELIVERY_FAILED');
    await expect(sender.send(WELCOME)).rejects.toMatchObject({ code: 'EMAIL_DELIVERY_FAILED' });
    email.failWith = null;
    await expect(sender.send(WELCOME)).resolves.toMatchObject({ status: 'SENT' });
    expect(statuses(emailDeliveries.entries)).toEqual(['FAILED', 'SENT']);
  });
});
