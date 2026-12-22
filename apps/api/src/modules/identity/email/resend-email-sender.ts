import { Logger } from '@nestjs/common';
import { AuthError } from '../shared/auth-error.js';
import { type AuthEmail, EmailSender, type EmailSendResult, emailKind } from '../shared/email-sender.js';
import { type EmailBrand, renderAuthEmail } from './email-templates.js';

const RESEND_API = 'https://api.resend.com';
const REQUEST_TIMEOUT_MS = 10_000;
const USER_AGENT = 'real-estate-api/1.0';

export interface ResendOptions {
  apiKey: string;
  from: { address: string; name: string };
  brand: EmailBrand;
}

/** Trạng thái domain gửi trên Resend. `UNKNOWN` = không kiểm tra được (khóa chỉ có quyền gửi, mất mạng, ...). */
export type SenderDomainStatus = 'VERIFIED' | 'NOT_VERIFIED' | 'NOT_FOUND' | 'UNKNOWN';

type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

async function readJson(response: Response): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await response.json();
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Gửi email qua Resend REST API (POST /emails) bằng `fetch` có sẵn của Node, không thêm thư viện.
 * - Khóa API chỉ nằm trong header Authorization; log không bao giờ chứa khóa, địa chỉ người nhận hay mã OTP.
 * - Lỗi mạng / Resend từ chối → `EMAIL_DELIVERY_FAILED`; Resend báo hết hạn mức → `EMAIL_QUOTA_EXCEEDED`.
 *   Không có cơ chế tự nâng gói: hết hạn mức thì dừng gửi.
 */
export class ResendEmailSender extends EmailSender {
  private readonly logger = new Logger('ResendEmail');

  constructor(
    private readonly options: ResendOptions,
    private readonly fetchImpl: FetchLike = (input, init) => fetch(input, init),
  ) {
    super();
  }

  async send(email: AuthEmail): Promise<EmailSendResult> {
    const kind = emailKind(email);
    const rendered = renderAuthEmail(email, this.options.brand);
    if (!rendered) {
      this.logger.warn(`Bỏ qua email ${kind}: loại email này không còn được gửi`);
      return { status: 'SKIPPED' };
    }

    let response: Response;
    try {
      response = await this.fetchImpl(`${RESEND_API}/emails`, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify({
          from: `${this.options.from.name} <${this.options.from.address}>`,
          to: [email.to],
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
          ...(this.options.brand.supportAddress ? { reply_to: this.options.brand.supportAddress } : {}),
          tags: [{ name: 'category', value: kind.toLowerCase() }],
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      const reason = error instanceof Error ? error.name : 'unknown';
      this.logger.error(`Không gửi được email ${kind}: không kết nối được Resend (${reason})`);
      throw new AuthError('EMAIL_DELIVERY_FAILED');
    }

    const body = await readJson(response);
    if (!response.ok) {
      // Chỉ ghi mã HTTP và tên lỗi của Resend; phần "message" có thể chứa địa chỉ email nên không ghi.
      const name = typeof body?.name === 'string' ? body.name.slice(0, 60) : 'unknown';
      this.logger.error(`Resend từ chối email ${kind}: HTTP ${response.status} ${name}`);
      if (response.status === 429 && name.includes('quota')) throw new AuthError('EMAIL_QUOTA_EXCEEDED');
      throw new AuthError('EMAIL_DELIVERY_FAILED');
    }
    const id = typeof body?.id === 'string' ? body.id.slice(0, 100) : null;
    this.logger.log(`Đã gửi email ${kind} qua Resend${id ? ` (id ${id})` : ''}`);
    return { status: 'SENT', providerMessageId: id };
  }

  /**
   * Kiểm tra domain của EMAIL_FROM đã được xác minh trên Resend (GET /domains).
   * Khóa chỉ có quyền gửi (sending access) không đọc được danh sách domain → `UNKNOWN`.
   */
  async checkSenderDomain(): Promise<SenderDomainStatus> {
    const domain = this.options.from.address.split('@')[1]?.toLowerCase();
    if (!domain) return 'NOT_FOUND';
    if (domain === 'resend.dev') return 'VERIFIED';
    try {
      const response = await this.fetchImpl(`${RESEND_API}/domains`, {
        method: 'GET',
        headers: this.headers(),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) return 'UNKNOWN';
      const body = await readJson(response);
      const domains = Array.isArray(body?.data) ? (body.data as Array<Record<string, unknown>>) : [];
      const match = domains.find((candidate) => String(candidate.name).toLowerCase() === domain);
      if (!match) return 'NOT_FOUND';
      return match.status === 'verified' ? 'VERIFIED' : 'NOT_VERIFIED';
    } catch {
      return 'UNKNOWN';
    }
  }

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.options.apiKey}`,
      'Content-Type': 'application/json',
      'User-Agent': USER_AGENT,
    };
  }
}
