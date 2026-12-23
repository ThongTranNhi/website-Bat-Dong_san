import { randomUUID } from 'node:crypto';
import { type AuditEntry, type AuditLogFilter, type AuditLogView, AuditTrail } from '../../src/modules/platform/audit-logs/audit-trail.js';
import {
  type NotificationInput,
  type NotificationView,
  Notifier,
  type SentNotificationView,
} from '../../src/modules/platform/notifications/notifier.js';
import { SettingsStore, type StoredSetting } from '../../src/modules/platform/settings/app-settings.js';
import {
  type ArticleDetail,
  type ArticleFilter,
  type ArticleInput,
  ArticlesRepository,
  type ArticleStatus,
} from '../../src/modules/content/articles/articles.repository.js';
import {
  type AbuseReason,
  AbuseReportsRepository,
  type AbuseReportView,
  type AbuseStatus,
} from '../../src/modules/platform/abuse-reports/abuse-reports.repository.js';
import type { SettingKey } from '../../src/modules/platform/settings/setting-definitions.js';

export class InMemoryAuditTrail extends AuditTrail {
  readonly entries: (AuditEntry & { id: string; createdAt: Date })[] = [];

  async record(entry: AuditEntry): Promise<void> {
    this.entries.push({ ...entry, id: randomUUID(), createdAt: new Date() });
  }

  actions(): string[] {
    return this.entries.map((entry) => entry.action);
  }

  async list(filter: AuditLogFilter): Promise<{ items: AuditLogView[]; total: number }> {
    const rows = this.entries
      .filter((entry) => !filter.action || entry.action === filter.action)
      .filter((entry) => !filter.actorId || entry.actorId === filter.actorId)
      .filter((entry) => !filter.targetType || entry.targetType === filter.targetType)
      .filter((entry) => !filter.targetId || entry.targetId === filter.targetId)
      .reverse();
    const start = (filter.page - 1) * filter.pageSize;
    return {
      total: rows.length,
      items: rows.slice(start, start + filter.pageSize).map((entry) => ({
        id: entry.id,
        action: entry.action,
        targetType: entry.targetType ?? null,
        targetId: entry.targetId ?? null,
        metadata: entry.metadata ?? null,
        actor: entry.actorId ? { id: entry.actorId, displayName: null } : null,
        createdAt: entry.createdAt.toISOString(),
      })),
    };
  }
}

interface StoredNotification extends NotificationView {
  userId: string;
  senderId: string | null;
}

export class InMemoryNotifier extends Notifier {
  readonly items: StoredNotification[] = [];

  async notify(userIds: readonly string[], input: NotificationInput): Promise<number> {
    for (const userId of new Set(userIds)) {
      this.items.push({
        id: randomUUID(),
        userId,
        senderId: input.senderId ?? null,
        type: input.type,
        title: input.title,
        body: input.body ?? null,
        link: input.link ?? null,
        readAt: null,
        createdAt: new Date(Date.now() + this.items.length).toISOString(),
      });
    }
    return new Set(userIds).size;
  }

  forUser(userId: string): StoredNotification[] {
    return this.items.filter((item) => item.userId === userId);
  }

  async listForUser(userId: string, page: number, pageSize: number) {
    const rows = this.forUser(userId).reverse();
    const start = (page - 1) * pageSize;
    return {
      items: rows.slice(start, start + pageSize).map(({ userId: _u, senderId: _s, ...view }) => view),
      total: rows.length,
      unread: rows.filter((row) => !row.readAt).length,
    };
  }

  async markRead(userId: string, id: string | null, at: Date): Promise<number> {
    let count = 0;
    for (const item of this.items) {
      if (item.userId === userId && !item.readAt && (!id || item.id === id)) {
        item.readAt = at.toISOString();
        count += 1;
      }
    }
    return count;
  }

  async listSent(page: number, pageSize: number): Promise<{ items: SentNotificationView[]; total: number }> {
    const rows = this.items.filter((item) => item.type === 'ANNOUNCEMENT').reverse();
    const start = (page - 1) * pageSize;
    return {
      total: rows.length,
      items: rows.slice(start, start + pageSize).map(({ userId, senderId, ...view }) => ({
        ...view,
        recipient: { id: userId, displayName: null },
        sender: senderId ? { id: senderId, displayName: null } : null,
      })),
    };
  }
}

export class InMemorySettingsStore extends SettingsStore {
  readonly values = new Map<string, { value: unknown; actorId: string; updatedAt: Date }>();

  async all(): Promise<StoredSetting[]> {
    return [...this.values].map(([key, row]) => ({ key, value: row.value, updatedAt: row.updatedAt, updatedBy: { id: row.actorId, displayName: null } }));
  }

  async put(key: SettingKey, value: unknown, actorId: string): Promise<void> {
    this.values.set(key, { value, actorId, updatedAt: new Date() });
  }

  async reset(key: SettingKey): Promise<void> {
    this.values.delete(key);
  }
}

export function createPlatformFakes() {
  return {
    articles: new InMemoryArticlesRepository(),
    abuseReports: new InMemoryAbuseReportsRepository(),
    audit: new InMemoryAuditTrail(),
    notifier: new InMemoryNotifier(),
    settings: new InMemorySettingsStore(),
  };
}

export class InMemoryArticlesRepository extends ArticlesRepository {
  readonly rows = new Map<string, ArticleDetail>();

  async list(filter: ArticleFilter) {
    const q = filter.q?.toLowerCase();
    const rows = [...this.rows.values()]
      .filter((row) => !filter.status || row.status === filter.status)
      .filter((row) => !filter.category || row.category === filter.category)
      .filter((row) => !q || row.title.toLowerCase().includes(q) || row.slug.includes(q))
      .sort((a, b) => (b.publishedAt ?? '9').localeCompare(a.publishedAt ?? '9'));
    const start = (filter.page - 1) * filter.pageSize;
    return { total: rows.length, items: rows.slice(start, start + filter.pageSize).map(({ body: _b, createdAt: _c, ...row }) => row) };
  }

  async findById(id: string) {
    return this.rows.get(id) ?? null;
  }

  async findPublishedBySlug(slug: string) {
    return [...this.rows.values()].find((row) => row.slug === slug && row.status === 'PUBLISHED') ?? null;
  }

  async create(input: ArticleInput & { authorId: string }) {
    if ([...this.rows.values()].some((row) => row.slug === input.slug)) return null;
    const id = randomUUID();
    const now = new Date().toISOString();
    const { authorId, ...fields } = input;
    this.rows.set(id, { id, ...fields, status: 'DRAFT', publishedAt: null, createdAt: now, updatedAt: now, author: { id: authorId, displayName: null } });
    return { id };
  }

  async update(id: string, changes: Partial<ArticleInput>) {
    const row = this.rows.get(id);
    if (!row) return false;
    if (changes.slug && [...this.rows.values()].some((other) => other.id !== id && other.slug === changes.slug)) return 'conflict' as const;
    this.rows.set(id, { ...row, ...changes, updatedAt: new Date().toISOString() });
    return true;
  }

  async setStatus(id: string, status: ArticleStatus, publishedAt: Date | null) {
    const row = this.rows.get(id);
    if (!row) return false;
    this.rows.set(id, { ...row, status, publishedAt: publishedAt?.toISOString() ?? null });
    return true;
  }
}

export class InMemoryAbuseReportsRepository extends AbuseReportsRepository {
  /** slug → id của tin đang công khai. */
  readonly published = new Map<string, string>();
  readonly rows: (AbuseReportView & { listingId: string })[] = [];

  async findPublishedListingId(slug: string) {
    return this.published.get(slug) ?? null;
  }

  async hasRecentOpen(listingId: string, reason: AbuseReason, since: Date) {
    return this.rows.some((row) => row.listingId === listingId && row.reason === reason && row.status === 'OPEN' && new Date(row.createdAt) >= since);
  }

  async create(input: { listingId: string; reason: AbuseReason; detail: string | null; reporterId: string | null }) {
    const id = randomUUID();
    const slug = [...this.published].find(([, value]) => value === input.listingId)?.[0] ?? null;
    this.rows.push({
      id,
      listingId: input.listingId,
      listing: { id: input.listingId, slug, code: null, title: null, status: 'PUBLISHED' },
      reason: input.reason,
      detail: input.detail,
      reporter: null,
      status: 'OPEN',
      resolutionNote: null,
      handledBy: null,
      handledAt: null,
      createdAt: new Date().toISOString(),
    });
    return { id };
  }

  async list(filter: { status?: AbuseStatus; page: number; pageSize: number }) {
    const rows = this.rows.filter((row) => !filter.status || row.status === filter.status).reverse();
    const start = (filter.page - 1) * filter.pageSize;
    return { total: rows.length, items: rows.slice(start, start + filter.pageSize).map(({ listingId: _l, ...row }) => row) };
  }

  async countOpen() {
    return this.rows.filter((row) => row.status === 'OPEN').length;
  }

  async resolve(id: string, input: { status: Exclude<AbuseStatus, 'OPEN'>; note: string | null; handledById: string; at: Date }) {
    const row = this.rows.find((item) => item.id === id && item.status === 'OPEN');
    if (!row) return false;
    Object.assign(row, { status: input.status, resolutionNote: input.note, handledBy: { id: input.handledById, displayName: null }, handledAt: input.at.toISOString() });
    return true;
  }

  async findListingId(id: string) {
    return this.rows.find((row) => row.id === id)?.listingId ?? null;
  }
}
