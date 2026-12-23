export const ABUSE_REASONS = ['FAKE_LISTING', 'WRONG_INFORMATION', 'ALREADY_SOLD', 'SCAM', 'SPAM', 'OTHER'] as const;
export type AbuseReason = (typeof ABUSE_REASONS)[number];
export const ABUSE_STATUSES = ['OPEN', 'RESOLVED', 'DISMISSED'] as const;
export type AbuseStatus = (typeof ABUSE_STATUSES)[number];

export interface AbuseReportView {
  id: string;
  listing: { id: string; slug: string | null; code: string | null; title: string | null; status: string };
  reason: AbuseReason;
  detail: string | null;
  reporter: { id: string; displayName: string | null } | null;
  status: AbuseStatus;
  resolutionNote: string | null;
  handledBy: { id: string; displayName: string | null } | null;
  handledAt: string | null;
  createdAt: string;
}

export abstract class AbuseReportsRepository {
  /** Id tin đang công khai có slug này. */
  abstract findPublishedListingId(slug: string): Promise<string | null>;
  /** Có báo cáo cùng tin + lý do đang mở trong khoảng gần đây (chống gửi lặp). */
  abstract hasRecentOpen(listingId: string, reason: AbuseReason, since: Date): Promise<boolean>;
  abstract create(input: { listingId: string; reason: AbuseReason; detail: string | null; reporterId: string | null }): Promise<{ id: string }>;
  abstract list(filter: { status?: AbuseStatus; page: number; pageSize: number }): Promise<{ items: AbuseReportView[]; total: number }>;
  abstract countOpen(): Promise<number>;
  /** Chỉ xử lý báo cáo đang OPEN. */
  abstract resolve(id: string, input: { status: Exclude<AbuseStatus, 'OPEN'>; note: string | null; handledById: string; at: Date }): Promise<boolean>;
  abstract findListingId(id: string): Promise<string | null>;
}
