import { Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  type NotificationInput,
  type NotificationView,
  Notifier,
  type SentNotificationView,
} from './notifier.js';

const PERSON = { select: { id: true, profile: { select: { displayName: true } } } } as const;

function toView(row: {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  readAt: Date | null;
  createdAt: Date;
}): NotificationView {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    link: row.link,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class PrismaNotifier extends Notifier {
  private readonly logger = new Logger('Notifier');

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    super();
  }

  async notify(userIds: readonly string[], input: NotificationInput): Promise<number> {
    if (userIds.length === 0) return 0;
    try {
      const { count } = await this.prisma.notification.createMany({
        data: [...new Set(userIds)].map((userId) => ({
          userId,
          type: input.type,
          title: input.title,
          body: input.body ?? null,
          link: input.link ?? null,
          senderId: input.senderId ?? null,
        })),
      });
      return count;
    } catch (error) {
      this.logger.error(`Không tạo được thông báo ${input.type}: ${error instanceof Error ? error.message : 'unknown'}`);
      return 0;
    }
  }

  async listForUser(userId: string, page: number, pageSize: number) {
    const [rows, total, unread] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.notification.count({ where: { userId } }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
    ]);
    return { items: rows.map(toView), total, unread };
  }

  async markRead(userId: string, id: string | null, at: Date): Promise<number> {
    const { count } = await this.prisma.notification.updateMany({
      where: { userId, readAt: null, ...(id ? { id } : {}) },
      data: { readAt: at },
    });
    return count;
  }

  async listSent(page: number, pageSize: number): Promise<{ items: SentNotificationView[]; total: number }> {
    const where = { type: 'ANNOUNCEMENT' };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        include: { user: PERSON, sender: PERSON },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.notification.count({ where }),
    ]);
    return {
      total,
      items: rows.map((row) => ({
        ...toView(row),
        recipient: { id: row.user.id, displayName: row.user.profile?.displayName ?? null },
        sender: row.sender ? { id: row.sender.id, displayName: row.sender.profile?.displayName ?? null } : null,
      })),
    };
  }
}
