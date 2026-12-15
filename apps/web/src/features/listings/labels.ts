import type { Direction, LegalStatus, MemberListingStatus } from './types';

export const STATUS_LABELS: Record<MemberListingStatus, { label: string; tone: string }> = {
  DRAFT: { label: 'Bản nháp', tone: 'bg-slate-100 text-slate-700' },
  PENDING_REVIEW: { label: 'Chờ duyệt', tone: 'bg-amber-50 text-amber-800' },
  CHANGES_REQUESTED: { label: 'Cần chỉnh sửa', tone: 'bg-orange-50 text-orange-800' },
  REJECTED: { label: 'Bị từ chối', tone: 'bg-red-50 text-red-800' },
  PUBLISHED: { label: 'Đang hiển thị', tone: 'bg-green-50 text-green-800' },
  HIDDEN: { label: 'Đang ẩn', tone: 'bg-slate-100 text-slate-700' },
  ARCHIVED: { label: 'Đã lưu trữ', tone: 'bg-slate-100 text-slate-500' },
  EXPIRED: { label: 'Hết hạn', tone: 'bg-red-50 text-red-800' },
};

export const LEGAL_LABELS: Record<LegalStatus, string> = {
  PINK_BOOK: 'Sổ hồng / Sổ đỏ',
  SALE_CONTRACT: 'Hợp đồng mua bán',
  PENDING_BOOK: 'Đang chờ sổ',
  OTHER: 'Khác',
};

export const DIRECTION_LABELS: Record<Direction, string> = {
  NORTH: 'Bắc',
  NORTH_EAST: 'Đông Bắc',
  EAST: 'Đông',
  SOUTH_EAST: 'Đông Nam',
  SOUTH: 'Nam',
  SOUTH_WEST: 'Tây Nam',
  WEST: 'Tây',
  NORTH_WEST: 'Tây Bắc',
};

/** Tên trường còn thiếu (details của lỗi LISTING_INCOMPLETE) và bước của trình đăng tin chứa trường đó. */
export const MISSING_FIELDS: Record<string, { label: string; step: number }> = {
  publicAddress: { label: 'Khu vực hiển thị (tên đường)', step: 2 },
  fullAddress: { label: 'Địa chỉ chính xác', step: 2 },
  location: { label: 'Vị trí trên bản đồ', step: 2 },
  title: { label: 'Tiêu đề', step: 3 },
  description: { label: 'Mô tả', step: 3 },
  priceAmount: { label: 'Giá (hoặc chọn "Thỏa thuận")', step: 3 },
  area: { label: 'Diện tích', step: 3 },
  legalStatus: { label: 'Pháp lý', step: 3 },
  photos: { label: 'Ít nhất 3 ảnh', step: 4 },
  ownerName: { label: 'Tên chủ nhà', step: 5 },
  ownerPhone: { label: 'Số điện thoại chủ nhà', step: 5 },
};

/** "8500000000" → "8,5 tỷ"; "15000000" → "15 triệu". */
export function formatPrice(amount: number | null, perMonth = false): string {
  if (amount === null) return 'Thỏa thuận';
  const suffix = perMonth ? '/tháng' : '';
  if (amount >= 1_000_000_000)
    return `${(amount / 1_000_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} tỷ${suffix}`;
  if (amount >= 1_000_000)
    return `${(amount / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} triệu${suffix}`;
  return `${amount.toLocaleString('vi-VN')} đ${suffix}`;
}

export function formatDate(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';
}
