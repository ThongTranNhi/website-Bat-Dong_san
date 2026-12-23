import type { ListingStatus, UserStatus } from './types';

export const LISTING_STATUS_LABEL: Record<ListingStatus, string> = {
  DRAFT: 'Nháp',
  PENDING_REVIEW: 'Chờ duyệt',
  CHANGES_REQUESTED: 'Cần chỉnh sửa',
  REJECTED: 'Bị từ chối',
  PUBLISHED: 'Đang hiển thị',
  HIDDEN: 'Tạm ẩn',
  ARCHIVED: 'Đã lưu trữ',
};

export const USER_STATUS_LABEL: Record<UserStatus, string> = {
  PENDING_VERIFICATION: 'Chưa kích hoạt',
  ACTIVE: 'Hoạt động',
  SUSPENDED: 'Bị khóa',
  DISABLED: 'Vô hiệu',
};

export const LEAD_STATUS_LABEL: Record<string, string> = {
  NEW: 'Mới',
  ASSIGNED: 'Đã phân công',
  CONTACTED: 'Đã liên hệ',
  QUALIFIED: 'Tiềm năng',
  VIEWING_SCHEDULED: 'Hẹn xem nhà',
  NEGOTIATING: 'Đàm phán',
  WON: 'Thành công',
  LOST: 'Thất bại',
};

export const LEAD_SOURCE_LABEL: Record<string, string> = {
  CONSULTATION: 'Tư vấn',
  VIEWING_REQUEST: 'Xem nhà',
  PRICE_LIST: 'Bảng giá',
  MANUAL: 'Nhập tay',
};

export const LEAD_STATUS_ORDER = ['NEW', 'ASSIGNED', 'CONTACTED', 'QUALIFIED', 'VIEWING_SCHEDULED', 'NEGOTIATING', 'WON', 'LOST'] as const;

export const LEAD_STATUS_TONE: Record<string, 'neutral' | 'good' | 'warning' | 'critical' | 'info'> = {
  NEW: 'warning',
  ASSIGNED: 'info',
  CONTACTED: 'info',
  QUALIFIED: 'info',
  VIEWING_SCHEDULED: 'info',
  NEGOTIATING: 'info',
  WON: 'good',
  LOST: 'neutral',
};

/** Chuyển trạng thái Lead hợp lệ (khớp lead-state.ts của API; API vẫn là nơi quyết định). */
export const LEAD_TRANSITIONS: Record<string, string[]> = {
  NEW: ['LOST'],
  ASSIGNED: ['CONTACTED', 'LOST'],
  CONTACTED: ['QUALIFIED', 'VIEWING_SCHEDULED', 'LOST'],
  QUALIFIED: ['VIEWING_SCHEDULED', 'NEGOTIATING', 'LOST'],
  VIEWING_SCHEDULED: ['QUALIFIED', 'NEGOTIATING', 'LOST'],
  NEGOTIATING: ['VIEWING_SCHEDULED', 'WON', 'LOST'],
  WON: [],
  LOST: ['CONTACTED'],
};

export const ACTIVITY_LABEL: Record<string, string> = {
  NOTE: 'Ghi chú tư vấn',
  CALL: 'Cuộc gọi',
  STATUS_CHANGE: 'Đổi trạng thái',
  ASSIGNMENT: 'Phân công',
  APPOINTMENT: 'Lịch hẹn',
  DEAL: 'Giao dịch',
};

export const APPOINTMENT_STATUS_LABEL: Record<string, string> = {
  SCHEDULED: 'Đã hẹn',
  COMPLETED: 'Đã xem nhà',
  CANCELLED: 'Đã hủy',
  NO_SHOW: 'Khách không đến',
};
export const APPOINTMENT_STATUS_TONE = { SCHEDULED: 'info', COMPLETED: 'good', CANCELLED: 'neutral', NO_SHOW: 'warning' } as const;

export const DEAL_STATUS_LABEL: Record<string, string> = {
  DEPOSITED: 'Đã đặt cọc',
  CONTRACT_SIGNED: 'Đã ký hợp đồng',
  COMPLETED: 'Hoàn tất',
  CANCELLED: 'Đã hủy',
};
export const DEAL_STATUS_TONE = { DEPOSITED: 'info', CONTRACT_SIGNED: 'info', COMPLETED: 'good', CANCELLED: 'neutral' } as const;
export const DEAL_TRANSITIONS: Record<string, string[]> = {
  DEPOSITED: ['CONTRACT_SIGNED', 'COMPLETED', 'CANCELLED'],
  CONTRACT_SIGNED: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

export const ARTICLE_STATUS_LABEL: Record<string, string> = { DRAFT: 'Nháp', PUBLISHED: 'Đã đăng', ARCHIVED: 'Đã gỡ' };
export const ARTICLE_STATUS_TONE = { DRAFT: 'warning', PUBLISHED: 'good', ARCHIVED: 'neutral' } as const;

export const ABUSE_REASON_LABEL: Record<string, string> = {
  FAKE_LISTING: 'Tin giả',
  WRONG_INFORMATION: 'Sai thông tin',
  ALREADY_SOLD: 'Đã bán / đã cho thuê',
  SCAM: 'Có dấu hiệu lừa đảo',
  SPAM: 'Tin rác',
  OTHER: 'Lý do khác',
};
export const ABUSE_STATUS_LABEL: Record<string, string> = { OPEN: 'Chờ xử lý', RESOLVED: 'Đã xử lý', DISMISSED: 'Không vi phạm' };
export const ABUSE_STATUS_TONE = { OPEN: 'warning', RESOLVED: 'good', DISMISSED: 'neutral' } as const;

export const AUDIT_ACTION_LABEL: Record<string, string> = {
  ACCOUNT_SUSPENDED: 'Khóa tài khoản',
  ACCOUNT_REACTIVATED: 'Mở khóa tài khoản',
  STAFF_CREATED: 'Tạo tài khoản nhân viên',
  ROLE_CHANGED: 'Đổi vai trò',
  LISTING_APPROVED: 'Duyệt tin',
  LISTING_REJECTED: 'Từ chối tin',
  LISTING_CHANGES_REQUESTED: 'Yêu cầu sửa tin',
  LEAD_CREATED: 'Tạo Lead',
  LEAD_ASSIGNED: 'Phân công Lead',
  LEAD_UNASSIGNED: 'Bỏ phân công Lead',
  LEAD_STATUS_CHANGED: 'Đổi trạng thái Lead',
  APPOINTMENT_CREATED: 'Tạo lịch hẹn',
  APPOINTMENT_UPDATED: 'Cập nhật lịch hẹn',
  DEAL_RECORDED: 'Ghi nhận giao dịch',
  DEAL_STATUS_CHANGED: 'Đổi trạng thái giao dịch',
  ARTICLE_CREATED: 'Tạo bài viết',
  ARTICLE_UPDATED: 'Sửa bài viết',
  ARTICLE_PUBLISHED: 'Đăng bài viết',
  ARTICLE_ARCHIVED: 'Gỡ bài viết',
  ARTICLE_DRAFT: 'Đưa bài viết về nháp',
  ABUSE_REPORT_RESOLVED: 'Xử lý báo cáo vi phạm',
  ABUSE_REPORT_DISMISSED: 'Bác báo cáo vi phạm',
  NOTIFICATION_SENT: 'Gửi thông báo',
  SETTING_UPDATED: 'Đổi cài đặt',
  SETTING_RESET: 'Khôi phục cài đặt mặc định',
};

export const ROLE_LABEL: Record<string, string> = {
  MEMBER: 'Thành viên',
  EMPLOYEE: 'Nhân viên',
  TEAM_LEAD: 'Trưởng nhóm',
  ADMIN: 'Quản trị',
  SUPER_ADMIN: 'Quản trị cấp cao',
};

export const TRANSACTION_LABEL: Record<string, string> = { SALE: 'Bán', RENT: 'Cho thuê' };

export const CHECKLIST_LABEL: Record<string, string> = {
  LEGAL_DOCUMENTS_VERIFIED: 'Giấy tờ pháp lý hợp lệ',
  ADDRESS_VERIFIED: 'Địa chỉ đã xác minh',
  PRICE_REASONABLE: 'Giá hợp lý',
  CONTENT_ACCURATE: 'Nội dung chính xác',
  NO_CONTACT_INFO_IN_CONTENT: 'Không có thông tin liên hệ trong nội dung',
};

export const REASON_LABEL: Record<string, string> = {
  INCOMPLETE_INFORMATION: 'Thiếu thông tin',
  INACCURATE_INFORMATION: 'Thông tin không chính xác',
  INVALID_LEGAL_DOCUMENTS: 'Giấy tờ pháp lý không hợp lệ',
  CONTACT_INFO_IN_CONTENT: 'Có thông tin liên hệ trong nội dung',
  PROHIBITED_CONTENT: 'Nội dung bị cấm',
  DUPLICATE_LISTING: 'Tin trùng lặp',
  PRICE_UNREALISTIC: 'Giá không thực tế',
  OTHER: 'Lý do khác',
};

export const SUSPEND_REASON_LABEL: Record<string, string> = {
  SPAM: 'Đăng tin rác',
  FRAUD: 'Nghi ngờ lừa đảo',
  POLICY_VIOLATION: 'Vi phạm quy định',
  OWNER_REQUEST: 'Theo yêu cầu chủ tài khoản',
  OTHER: 'Lý do khác',
};

const dateTime = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });
const number = new Intl.NumberFormat('vi-VN');

export function formatDateTime(value: string | null): string {
  return value ? dateTime.format(new Date(value)) : '—';
}

const dateOnly = new Intl.DateTimeFormat('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });
const timeOnly = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });

export function formatDay(value: string): string {
  return dateOnly.format(new Date(value));
}

export function formatTime(value: string): string {
  return timeOnly.format(new Date(value));
}

/** Giá trị cho <input type="datetime-local"> theo giờ Việt Nam (UTC+7, không đổi giờ mùa hè). */
export function toVietnamLocalInput(date: Date): string {
  return new Date(date.getTime() + 7 * 3_600_000).toISOString().slice(0, 16);
}

/** "2026-12-25T09:30" (giờ Việt Nam) → ISO có offset +07:00. */
export function fromVietnamLocalInput(value: string): string {
  return `${value}:00+07:00`;
}

/** Nhập tiền dạng "2.500.000.000" hoặc "2500000000" → số nguyên; rỗng → null; sai → NaN. */
export function parseMoney(value: string): number | null {
  const digits = value.replace(/[.\s,đ]/g, '');
  if (!digits) return null;
  return /^\d+$/.test(digits) ? Number(digits) : Number.NaN;
}

export function formatNumber(value: number): string {
  return number.format(value);
}

/** Giá VND: tỷ / triệu, kèm "/tháng" khi cho thuê. */
export function formatPrice(amount: number | null, unit: 'TOTAL' | 'PER_MONTH' = 'TOTAL'): string {
  if (amount === null) return 'Thỏa thuận';
  const suffix = unit === 'PER_MONTH' ? '/tháng' : '';
  if (amount >= 1_000_000_000) return `${number.format(Math.round(amount / 10_000_000) / 100)} tỷ${suffix}`;
  if (amount >= 1_000_000) return `${number.format(Math.round(amount / 10_000) / 100)} triệu${suffix}`;
  return `${number.format(amount)} đ${suffix}`;
}

export function sum(record: Record<string, number>): number {
  return Object.values(record).reduce((total, value) => total + value, 0);
}
