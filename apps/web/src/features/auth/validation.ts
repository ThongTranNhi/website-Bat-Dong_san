/** Kiểm tra phía client, cùng quy tắc với backend (backend vẫn là nơi quyết định). */

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

/** Số di động Việt Nam: 0912345678, +84912345678, 84912345678; cho phép khoảng trắng, dấu chấm, gạch. */
export function isValidVietnamesePhone(value: string): boolean {
  const compact = value.trim().replace(/[\s.\-()]/g, '');
  return /^(?:\+84|84|0)[35789]\d{8}$/.test(compact);
}

export function validatePhone(value: string): string | null {
  if (!value.trim()) return 'Vui lòng nhập số điện thoại.';
  return isValidVietnamesePhone(value) ? null : 'Số di động Việt Nam không hợp lệ (ví dụ 0912 345 678).';
}

export function validateNewPassword(value: string): string | null {
  if (value.length < PASSWORD_MIN_LENGTH) return `Mật khẩu cần tối thiểu ${PASSWORD_MIN_LENGTH} ký tự.`;
  if (value.length > PASSWORD_MAX_LENGTH) return `Mật khẩu tối đa ${PASSWORD_MAX_LENGTH} ký tự.`;
  return null;
}

export function validateConfirm(password: string, confirm: string): string | null {
  return password === confirm ? null : 'Mật khẩu xác nhận không khớp.';
}

export function validateFullName(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed.length < 2) return 'Vui lòng nhập họ và tên.';
  return trimmed.length > 100 ? 'Họ tên tối đa 100 ký tự.' : null;
}

export function validateOptionalEmail(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed) && trimmed.length <= 254 ? null : 'Email không hợp lệ.';
}

/** Độ mạnh mật khẩu gợi ý (0–4), chỉ để hiển thị. */
export function passwordStrength(value: string): number {
  if (!value) return 0;
  let score = value.length >= PASSWORD_MIN_LENGTH ? 1 : 0;
  if (value.length >= 14) score += 1;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
  if (/\d/.test(value) && /[^A-Za-z0-9]/.test(value)) score += 1;
  return Math.min(score, 4);
}

/** Đường dẫn chuyển tiếp sau đăng nhập: chỉ chấp nhận đường dẫn nội bộ (chống open redirect). */
export function safeNextPath(value: string | null | undefined, fallback = '/tai-khoan'): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback;
  return value;
}
