import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import type { SessionRecord, SessionRevokeReason } from './session.types.js';
import { type NewSession, type SessionRotation, SessionsRepository } from './sessions.repository.js';

@Injectable()
export class PrismaSessionsRepository extends SessionsRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    super();
  }

  create(input: NewSession): Promise<SessionRecord> {
    return this.prisma.session.create({
      data: {
        userId: input.userId,
        refreshTokenHash: input.refreshTokenHash,
        tokenFamily: input.tokenFamily,
        userAgent: input.userAgent,
        ipAddress: input.ipAddress,
        lastUsedAt: input.now,
        createdAt: input.now,
        expiresAt: input.expiresAt,
      },
    });
  }

  findById(id: string): Promise<SessionRecord | null> {
    return this.prisma.session.findUnique({ where: { id } });
  }

  findByRefreshTokenHash(refreshTokenHash: string): Promise<SessionRecord | null> {
    return this.prisma.session.findUnique({ where: { refreshTokenHash } });
  }

  rotate(currentSessionId: string, next: SessionRotation): Promise<SessionRecord | null> {
    return this.prisma.$transaction(async (tx) => {
      // Cập nhật có điều kiện: chỉ một request thắng khi hai request dùng cùng refresh token.
      const revoked = await tx.session.updateManyAndReturn({
        where: { id: currentSessionId, revokedAt: null },
        data: { revokedAt: next.now, revokedReason: 'ROTATED' },
        select: { userId: true, tokenFamily: true },
      });
      const current = revoked[0];
      if (!current) return null;

      return tx.session.create({
        data: {
          userId: current.userId,
          tokenFamily: current.tokenFamily,
          refreshTokenHash: next.refreshTokenHash,
          userAgent: next.userAgent,
          ipAddress: next.ipAddress,
          lastUsedAt: next.now,
          createdAt: next.now,
          expiresAt: next.expiresAt,
        },
      });
    });
  }

  async revokeFamily(tokenFamily: string, reason: SessionRevokeReason, now: Date): Promise<number> {
    const result = await this.prisma.session.updateMany({
      where: { tokenFamily, revokedAt: null },
      data: { revokedAt: now, revokedReason: reason },
    });
    return result.count;
  }

  async revokeAllForUser(userId: string, reason: SessionRevokeReason, now: Date): Promise<number> {
    const result = await this.prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: now, revokedReason: reason },
    });
    return result.count;
  }

  listActiveForUser(userId: string, now: Date): Promise<SessionRecord[]> {
    return this.prisma.session.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: now } },
      orderBy: { lastUsedAt: 'desc' },
    });
  }
}
