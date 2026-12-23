/** Một thao tác quản trị / CRM cần lưu vết. Không đưa mật khẩu, token, số điện thoại hay nội dung tự do vào metadata. */
export interface AuditEntry {
  actorId: string | null;
  /** Mã hành động viết hoa, ví dụ LEAD_ASSIGNED. */
  action: string;
  targetType?: string;
  targetId?: string;
  /** Dữ liệu ngắn có cấu trúc (mã lý do, trạng thái cũ / mới...). */
  metadata?: Record<string, string | number | boolean | null>;
}

export interface AuditLogView {
  id: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  metadata: Record<string, unknown> | null;
  actor: { id: string; displayName: string | null } | null;
  createdAt: string;
}

export interface AuditLogFilter {
  action?: string;
  actorId?: string;
  targetType?: string;
  targetId?: string;
  page: number;
  pageSize: number;
}

/** Ghi nhật ký kiểm toán. Lỗi ghi nhật ký không được làm hỏng thao tác chính (bản Prisma tự nuốt lỗi và log). */
export abstract class AuditTrail {
  abstract record(entry: AuditEntry): Promise<void>;
  abstract list(filter: AuditLogFilter): Promise<{ items: AuditLogView[]; total: number }>;
}
