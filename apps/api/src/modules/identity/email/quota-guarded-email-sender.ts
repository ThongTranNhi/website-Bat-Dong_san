import { type AuthEmail, EmailSender, type EmailSendResult, emailKind, isDeliverableEmail } from '../shared/email-sender.js';
import type { EmailQuota } from './email-quota.js';

/**
 * Bọc nhà cung cấp email: giữ chỗ hạn mức nguyên tử trước khi gửi, rồi chốt kết quả (SENT / FAILED / trả chỗ).
 * Mọi email của Identity đi qua lớp này, nên không đường gửi nào (kể cả gửi đồng thời) vượt được hạn mức.
 */
export class QuotaGuardedEmailSender extends EmailSender {
  constructor(
    private readonly provider: EmailSender,
    private readonly quota: EmailQuota,
  ) {
    super();
  }

  async send(email: AuthEmail): Promise<EmailSendResult> {
    // Email không được gửi thật: không kiểm tra hạn mức, để lỗi hết hạn mức không chỉ xuất hiện với tài khoản có thật
    // (luồng cũ chỉ gọi send khi email có tài khoản: báo lỗi khác nhau sẽ lộ email nào đã đăng ký).
    if (!isDeliverableEmail(email)) return { status: 'SKIPPED' };
    const kind = emailKind(email);
    const reservation = await this.quota.reserve(kind);
    let result: EmailSendResult;
    try {
      result = await this.provider.send(email);
    } catch (error) {
      await this.quota.settle(reservation, kind, { status: 'FAILED' });
      throw error;
    }
    await this.quota.settle(
      reservation,
      kind,
      result.status === 'SENT' ? { status: 'SENT', providerMessageId: result.providerMessageId } : { status: 'SKIPPED' },
    );
    return result;
  }
}
