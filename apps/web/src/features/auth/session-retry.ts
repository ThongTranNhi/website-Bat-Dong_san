/**
 * Lỗi tạm thời khi làm mới phiên: mất mạng (status 0), bị giới hạn tần suất (429) hoặc máy chủ lỗi (5xx).
 * Khi đó cookie refresh vẫn có thể còn hiệu lực: không được coi là đã đăng xuất, chỉ thử lại sau.
 * Chỉ 4xx khác (401 hết phiên / bị thu hồi…) mới là đăng xuất thật.
 */
export function isTransientStatus(status: number): boolean {
  return status === 0 || status === 429 || status >= 500;
}

/** Thời gian chờ trước lần thử lại thứ `attempt` (0, 1, 2…): theo Retry-After nếu có, tối đa 10 giây. */
export function retryDelayMs(attempt: number, retryAfterSeconds?: number): number {
  const base = retryAfterSeconds && retryAfterSeconds > 0 ? retryAfterSeconds * 1000 : 1000 * 2 ** attempt;
  return Math.min(base, 10_000);
}
