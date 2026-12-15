/**
 * Chuẩn hóa số di động Việt Nam về dạng E.164 (+84xxxxxxxxx) để tra cứu và kiểm tra trùng.
 * Nhận 0912345678, +84912345678, 84912345678, có thể kèm khoảng trắng, dấu chấm, gạch ngang hoặc ngoặc.
 * Đầu số di động hợp lệ: 3, 5, 7, 8, 9 (sau số 0). Trả `null` nếu không phải số di động Việt Nam.
 */
export function normalizePhone(input: string): string | null {
  const compact = input.trim().replace(/[\s.\-()]/g, '');
  const match = /^(?:\+84|84|0)([35789]\d{8})$/.exec(compact);
  return match ? `+84${match[1]}` : null;
}

/** Hiển thị dạng 0912 345 678 cho chính chủ. */
export function formatPhoneForDisplay(normalized: string): string {
  const local = `0${normalized.slice(3)}`;
  return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
}

/** Che số cho log: +84*******678. Không bao giờ ghi số đầy đủ vào log. */
export function maskPhone(normalized: string): string {
  return `${normalized.slice(0, 3)}${'*'.repeat(Math.max(0, normalized.length - 6))}${normalized.slice(-3)}`;
}
