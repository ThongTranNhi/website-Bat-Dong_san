/**
 * Chuẩn hóa email để tra cứu và kiểm tra trùng: trim và chuyển chữ thường.
 * Không bỏ dấu chấm hay "+tag" vì quy tắc đó chỉ đúng với một số nhà cung cấp email.
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Che email để ghi log hoặc hiển thị: "thong@gmail.com" → "t***@gmail.com". Không đủ để liên hệ người dùng. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at <= 0) return '***';
  return `${email[0]}***${email.slice(at)}`;
}
