import { type AdminOverview, AdminOverviewQuery, dayRange } from '../../src/modules/platform/reports/admin-overview.query.js';

/** Trả số liệu cố định; ghi lại tham số để test kiểm tra. */
export class FakeAdminOverviewQuery extends AdminOverviewQuery {
  readonly calls: { now: Date; days: number }[] = [];

  async overview(now: Date, days: number): Promise<AdminOverview> {
    this.calls.push({ now, days });
    return {
      generatedAt: now.toISOString(),
      listingsByStatus: { PENDING_REVIEW: 2, PUBLISHED: 5 },
      pendingModeration: 2,
      membersByStatus: { ACTIVE: 3 },
      leadsByStatus: { NEW: 1 },
      daily: dayRange(now, days).map((date) => ({ date, listings: 0, leads: 0, members: 0 })),
    };
  }
}
