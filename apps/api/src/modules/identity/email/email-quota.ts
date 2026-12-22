import { Inject, Injectable, Logger } from '@nestjs/common';
import { APP_CONFIG } from '../../../config/app-config.token.js';
import type { AppConfig } from '../../../config/env.js';
import { AuthError } from '../shared/auth-error.js';
import { Clock } from '../shared/clock.js';
import {
  type DeliverySettlement,
  type EmailDeliveryStatus,
  EmailDeliveriesRepository,
  type QuotaWindow,
} from './email-deliveries.repository.js';

/** 00:00 UTC của ngày / tháng chứa `now` (Resend tính hạn mức theo ngày và tháng). */
function startOfUtcDay(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}
function startOfUtcMonth(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/**
 * Giữ số email gửi đi dưới EMAIL_DAILY_LIMIT / EMAIL_MONTHLY_LIMIT để không vượt gói (mặc định dưới gói miễn phí
 * của Resend) và không phát sinh chi phí. Hết hạn mức thì từ chối gửi (EMAIL_QUOTA_EXCEEDED) cho tới kỳ sau;
 * không bao giờ tự nâng gói. Mỗi email giữ chỗ nguyên tử trước khi gửi (`reserve`), nên nhiều request đồng thời,
 * kể cả trên nhiều instance API, không vượt được hạn mức.
 */
@Injectable()
export class EmailQuota {
  private readonly logger = new Logger(EmailQuota.name);

  constructor(
    @Inject(EmailDeliveriesRepository) private readonly deliveries: EmailDeliveriesRepository,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** Ném EMAIL_QUOTA_EXCEEDED nếu đã gửi đủ hạn mức ngày hoặc tháng. */
  async assertAvailable(): Promise<void> {
    const now = this.clock.now();
    const { dailyLimit, monthlyLimit } = this.config.email;
    const sentToday = await this.deliveries.countSentSince(startOfUtcDay(now));
    if (sentToday >= dailyLimit) {
      this.logger.warn(`Đã đạt hạn mức email trong ngày (${dailyLimit}); tạm dừng gửi tới 00:00 UTC`);
      throw new AuthError('EMAIL_QUOTA_EXCEEDED');
    }
    const sentThisMonth = await this.deliveries.countSentSince(startOfUtcMonth(now));
    if (sentThisMonth >= monthlyLimit) {
      this.logger.warn(`Đã đạt hạn mức email trong tháng (${monthlyLimit}); tạm dừng gửi tới tháng sau`);
      throw new AuthError('EMAIL_QUOTA_EXCEEDED');
    }
  }

  /**
   * Giữ chỗ cho một email loại `type` trước khi gửi. Hết hạn mức: ghi SKIPPED_QUOTA và ném EMAIL_QUOTA_EXCEEDED.
   * Trả id chỗ đã giữ; người gọi PHẢI `settle` sau khi gửi.
   */
  async reserve(type: string): Promise<string> {
    const now = this.clock.now();
    const { dailyLimit, monthlyLimit } = this.config.email;
    const window: QuotaWindow = { dayStart: startOfUtcDay(now), dailyLimit, monthStart: startOfUtcMonth(now), monthlyLimit };
    const id = await this.deliveries.reserve(type, now, window);
    if (id) return id;
    this.logger.warn(`Đã đạt hạn mức email (ngày ${dailyLimit} / tháng ${monthlyLimit}); tạm dừng gửi, không nâng gói`);
    await this.record(type, 'SKIPPED_QUOTA');
    throw new AuthError('EMAIL_QUOTA_EXCEEDED');
  }

  /** Chốt chỗ đã giữ. Lỗi ghi chỉ được log (email đã gửi rồi thì không báo lỗi cho người dùng). */
  async settle(id: string, type: string, outcome: DeliverySettlement): Promise<void> {
    try {
      await this.deliveries.settle(id, outcome);
    } catch (error) {
      this.logger.error(`Không chốt được lượt gửi email ${type}: ${error instanceof Error ? error.name : 'unknown'}`);
    }
  }

  /** Ghi kết quả gửi. Lỗi ghi chỉ được log: email đã gửi rồi thì không báo lỗi cho người dùng. */
  async record(type: string, status: EmailDeliveryStatus, providerMessageId: string | null = null): Promise<void> {
    try {
      await this.deliveries.record({ type, status, providerMessageId, at: this.clock.now() });
    } catch (error) {
      this.logger.error(`Không ghi được kết quả gửi email ${type}: ${error instanceof Error ? error.name : 'unknown'}`);
    }
  }
}
