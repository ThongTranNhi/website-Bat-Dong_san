import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { APP_CONFIG } from '../../../config/app-config.token.js';
import type { AppConfig } from '../../../config/env.js';
import { type EmailSender, LoggingEmailSender, NoopEmailSender } from '../shared/email-sender.js';
import { ResendEmailSender } from './resend-email-sender.js';

/**
 * Có gửi được email OTP không. `log` chỉ hợp lệ ngoài production: kiểm tra lại ở đây để dù cấu hình lọt qua
 * bước validate, production cũng không bao giờ ghi mã OTP ra log.
 */
export function emailDeliveryEnabled(config: AppConfig): boolean {
  return config.email.provider === 'resend' || (config.email.provider === 'log' && config.nodeEnv !== 'production');
}

function resendOptions(config: AppConfig) {
  if (config.email.provider !== 'resend' || !config.email.resend) return null;
  return {
    apiKey: config.email.resend.apiKey,
    from: config.email.from,
    brand: { name: config.email.from.name, supportAddress: config.email.supportAddress },
  };
}

/** Chọn nhà cung cấp theo EMAIL_PROVIDER: resend (thật), log (development), còn lại không gửi. */
export function createEmailProvider(config: AppConfig): EmailSender {
  const options = resendOptions(config);
  if (options) return new ResendEmailSender(options);
  if (emailDeliveryEnabled(config)) return new LoggingEmailSender();
  return new NoopEmailSender();
}

/**
 * Khi khởi động với EMAIL_PROVIDER=resend: kiểm tra domain của EMAIL_FROM đã xác minh trên Resend và ghi kết quả.
 * Không chặn khởi động (Resend có thể tạm lỗi); chạy nền để không làm chậm lúc mở cổng.
 */
@Injectable()
export class EmailProviderCheck implements OnApplicationBootstrap {
  private readonly logger = new Logger('EmailProvider');

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  onApplicationBootstrap(): void {
    const { provider } = this.config.email;
    if (provider !== 'resend') {
      this.logger.log(`EMAIL_PROVIDER=${provider}: ${emailDeliveryEnabled(this.config) ? 'chỉ ghi log (development)' : 'không gửi email'}`);
      return;
    }
    const options = resendOptions(this.config);
    if (!options || this.config.nodeEnv === 'test') return;
    void new ResendEmailSender(options).checkSenderDomain().then((status) => {
      const domain = options.from.address.split('@')[1];
      const messages = {
        VERIFIED: `Resend: domain gửi ${domain} đã xác minh`,
        NOT_VERIFIED: `Resend: domain gửi ${domain} CHƯA xác minh — email tới người dùng sẽ bị từ chối`,
        NOT_FOUND: `Resend: không thấy domain ${domain} trong tài khoản Resend — cần thêm và xác minh domain`,
        UNKNOWN: `Resend: không kiểm tra được domain ${domain} (khóa chỉ có quyền gửi hoặc lỗi mạng)`,
      } as const;
      if (status === 'VERIFIED') this.logger.log(messages[status]);
      else this.logger.warn(messages[status]);
      if (domain === 'resend.dev') {
        this.logger.warn('EMAIL_FROM dùng @resend.dev: chỉ gửi được tới email chủ tài khoản Resend (chế độ thử)');
      }
    });
  }
}
