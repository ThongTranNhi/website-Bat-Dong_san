/** Số liệu cho trang Tổng quan của Admin Dashboard. Mọi con số lấy từ database, không có số giả lập. */
export interface AdminOverview {
  generatedAt: string;
  /** Số tin theo trạng thái (DRAFT, PENDING_REVIEW, ...). */
  listingsByStatus: Record<string, number>;
  /** Revision đang chờ kiểm duyệt. */
  pendingModeration: number;
  /** Tài khoản thành viên (role MEMBER, chưa xóa) theo trạng thái. */
  membersByStatus: Record<string, number>;
  leadsByStatus: Record<string, number>;
  /** Số mới theo ngày (giờ Việt Nam), cũ nhất trước, gồm cả ngày bằng 0. */
  daily: { date: string; listings: number; leads: number; members: number }[];
}

export abstract class AdminOverviewQuery {
  /** `days`: số ngày gần nhất của chuỗi `daily`, tính cả hôm nay. */
  abstract overview(now: Date, days: number): Promise<AdminOverview>;
}

/** Ngày (YYYY-MM-DD) theo giờ Việt Nam (UTC+7, không có giờ mùa hè). */
export function vietnamDate(at: Date): string {
  return new Date(at.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
}

/** Danh sách `days` ngày liên tiếp kết thúc ở hôm nay (giờ Việt Nam). */
export function dayRange(now: Date, days: number): string[] {
  return Array.from({ length: days }, (_, index) => vietnamDate(new Date(now.getTime() - (days - 1 - index) * 86_400_000)));
}

/** Thời điểm bắt đầu (UTC) của ngày đầu tiên trong `dayRange`. */
export function rangeStart(now: Date, days: number): Date {
  return new Date(`${dayRange(now, days)[0]}T00:00:00+07:00`);
}
