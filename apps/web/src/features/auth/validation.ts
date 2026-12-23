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

// Dựng bằng RegExp vì tsconfig nhắm ES5 (literal cờ u bị từ chối); mọi trình duyệt hiện hành đều hỗ trợ.
const PERSON_NAME_PATTERN = new RegExp("^[\\p{L}\\p{M}][\\p{L}\\p{M} .'-]*$", 'u');

/** Họ tên khi đăng ký: như backend, chỉ gồm chữ cái (có dấu), khoảng trắng, dấu chấm, nháy, gạch nối. */
export function validatePersonName(value: string): string | null {
  const basic = validateFullName(value);
  if (basic) return basic;
  return PERSON_NAME_PATTERN.test(value.trim()) ? null : 'Họ tên chỉ gồm chữ cái và khoảng trắng (không chứa số hay ký tự đặc biệt).';
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmail(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return 'Vui lòng nhập email.';
  return EMAIL_PATTERN.test(trimmed) && trimmed.length <= 254 ? null : 'Email không hợp lệ (ví dụ ten@gmail.com).';
}

/** Ô đăng nhập nhận email hoặc số điện thoại. */
export function validateIdentifier(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return 'Vui lòng nhập email hoặc số điện thoại.';
  if (trimmed.includes('@')) return validateEmail(trimmed);
  return isValidVietnamesePhone(trimmed) ? null : 'Nhập email hoặc số di động Việt Nam hợp lệ.';
}

export function validateOptionalEmail(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  return EMAIL_PATTERN.test(trimmed) && trimmed.length <= 254 ? null : 'Email không hợp lệ.';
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
