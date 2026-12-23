import { Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import { type AuditEntry, type AuditLogFilter, type AuditLogView, AuditTrail } from './audit-trail.js';

@Injectable()
export class PrismaAuditTrail extends AuditTrail {
  private readonly logger = new Logger('AuditTrail');

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    super();
  }

  async record(entry: AuditEntry): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          actorId: entry.actorId,
          action: entry.action,
          targetType: entry.targetType ?? null,
          targetId: entry.targetId ?? null,
          metadata: entry.metadata ?? undefined,
        },
      });
    } catch (error) {
      // Không chặn thao tác chính; vẫn để lại dấu vết trong log máy chủ.
      this.logger.error(`Không ghi được audit ${entry.action}: ${error instanceof Error ? error.message : 'unknown'}`);
    }
  }

  async list(filter: AuditLogFilter): Promise<{ items: AuditLogView[]; total: number }> {
    const where: Prisma.AuditLogWhereInput = {
      ...(filter.action ? { action: filter.action } : {}),
      ...(filter.actorId ? { actorId: filter.actorId } : {}),
      ...(filter.targetType ? { targetType: filter.targetType } : {}),
      ...(filter.targetId ? { targetId: filter.targetId } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        include: { actor: { select: { id: true, profile: { select: { displayName: true } } } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return {
      total,
      items: rows.map((row) => ({
        id: row.id,
        action: row.action,
        targetType: row.targetType,
        targetId: row.targetId,
        metadata: (row.metadata as Record<string, unknown> | null) ?? null,
        actor: row.actor ? { id: row.actor.id, displayName: row.actor.profile?.displayName ?? null } : null,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }
}
