export interface NotificationInput {
  type: string;
  title: string;
  body?: string | null;
  /** Đường dẫn nội bộ bắt đầu bằng "/". */
  link?: string | null;
  senderId?: string | null;
}

export interface NotificationView {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface SentNotificationView extends NotificationView {
  recipient: { id: string; displayName: string | null };
  sender: { id: string; displayName: string | null } | null;
}

/** Thông báo trong ứng dụng. */
export abstract class Notifier {
  /** Gửi cho nhiều tài khoản; lỗi không làm hỏng thao tác gọi tới (bản Prisma nuốt lỗi và log). */
  abstract notify(userIds: readonly string[], input: NotificationInput): Promise<number>;
  abstract listForUser(userId: string, page: number, pageSize: number): Promise<{ items: NotificationView[]; total: number; unread: number }>;
  /** Đánh dấu đã đọc; `id` null = tất cả. Trả số bản ghi đổi. */
  abstract markRead(userId: string, id: string | null, at: Date): Promise<number>;
  /** Thông báo do nhân viên gửi (type ANNOUNCEMENT), mới nhất trước. */
  abstract listSent(page: number, pageSize: number): Promise<{ items: SentNotificationView[]; total: number }>;
}
