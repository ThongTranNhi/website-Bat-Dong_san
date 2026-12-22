export type EmailDeliveryStatus = 'SENT' | 'FAILED' | 'SKIPPED_QUOTA';

export interface EmailDeliveryEntry {
  /** Loại email (emailKind), ví dụ OTP_REGISTER. Không lưu người nhận hay nội dung. */
  type: string;
  status: EmailDeliveryStatus;
  providerMessageId: string | null;
  at: Date;
}

export interface QuotaWindow {
  dayStart: Date;
  dailyLimit: number;
  monthStart: Date;
  monthlyLimit: number;
}

/** Kết quả cuối của một lượt gửi đã giữ chỗ. `SKIPPED`: không gửi thật, trả lại chỗ. */
export type DeliverySettlement = { status: 'SENT'; providerMessageId: string | null } | { status: 'FAILED' } | { status: 'SKIPPED' };

/** Port ghi nhận kết quả gửi email, để đếm số email đã gửi trong ngày / tháng (hạn mức nhà cung cấp). */
export abstract class EmailDeliveriesRepository {
  /** Số email đã gửi thành công (SENT, gồm cả chỗ đang giữ) từ `since`. */
  abstract countSentSince(since: Date): Promise<number>;
  abstract record(entry: EmailDeliveryEntry): Promise<void>;
  /**
   * Giữ chỗ cho MỘT email, nguyên tử với mọi lượt giữ chỗ khác (kể cả ở instance API khác): đếm và ghi một hàng SENT
   * trong cùng một khóa. Trả id chỗ đã giữ, hoặc `null` khi đã đủ hạn mức ngày hoặc tháng (không ghi gì).
   */
  abstract reserve(type: string, at: Date, window: QuotaWindow): Promise<string | null>;
  /** Chốt chỗ đã giữ: SENT (kèm id của nhà cung cấp), FAILED (không tính hạn mức), SKIPPED (xóa chỗ). */
  abstract settle(id: string, outcome: DeliverySettlement): Promise<void>;
}
