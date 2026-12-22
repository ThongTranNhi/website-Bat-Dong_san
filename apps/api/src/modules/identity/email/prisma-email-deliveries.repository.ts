import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  type DeliverySettlement,
  type EmailDeliveryEntry,
  EmailDeliveriesRepository,
  type QuotaWindow,
} from './email-deliveries.repository.js';

/** Khóa advisory (theo transaction) cho việc giữ chỗ hạn mức email; giá trị cố định, chỉ dùng ở đây. */
const EMAIL_QUOTA_LOCK = 730_120_261_218;

@Injectable()
export class PrismaEmailDeliveriesRepository extends EmailDeliveriesRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    super();
  }

  async countSentSince(since: Date): Promise<number> {
    return this.prisma.emailDelivery.count({ where: { status: 'SENT', createdAt: { gte: since } } });
  }

  async reserve(type: string, at: Date, window: QuotaWindow): Promise<string | null> {
    return this.prisma.$transaction(async (tx) => {
      // Khóa giữ tới hết transaction: mọi lượt giữ chỗ (mọi instance API) xếp hàng, nên đếm + ghi không bị chen ngang.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${EMAIL_QUOTA_LOCK}::bigint)`;
      const sentToday = await tx.emailDelivery.count({ where: { status: 'SENT', createdAt: { gte: window.dayStart } } });
      if (sentToday >= window.dailyLimit) return null;
      const sentThisMonth = await tx.emailDelivery.count({ where: { status: 'SENT', createdAt: { gte: window.monthStart } } });
      if (sentThisMonth >= window.monthlyLimit) return null;
      const row = await tx.emailDelivery.create({ data: { type, status: 'SENT', createdAt: at }, select: { id: true } });
      return row.id;
    });
  }

  async settle(id: string, outcome: DeliverySettlement): Promise<void> {
    if (outcome.status === 'SKIPPED') {
      await this.prisma.emailDelivery.deleteMany({ where: { id } });
      return;
    }
    await this.prisma.emailDelivery.updateMany({
      where: { id },
      data: outcome.status === 'SENT' ? { providerMessageId: outcome.providerMessageId } : { status: 'FAILED' },
    });
  }

  async record(entry: EmailDeliveryEntry): Promise<void> {
    await this.prisma.emailDelivery.create({
      data: {
        type: entry.type,
        status: entry.status,
        providerMessageId: entry.providerMessageId,
        createdAt: entry.at,
      },
    });
  }
}
