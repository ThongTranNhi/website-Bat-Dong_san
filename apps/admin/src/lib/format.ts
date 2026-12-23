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
