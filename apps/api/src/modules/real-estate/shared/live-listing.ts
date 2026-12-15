import type { Prisma } from '../../../generated/prisma/client.js';

/**
 * Điều kiện tin còn hạn hiển thị (expiresAt null = không hết hạn, dành cho dữ liệu website có sẵn).
 * Dùng chung cho mọi truy vấn công khai cùng với status = PUBLISHED.
 */
export function notExpiredWhere(now: Date = new Date()): Prisma.ListingWhereInput {
  return { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] };
}
