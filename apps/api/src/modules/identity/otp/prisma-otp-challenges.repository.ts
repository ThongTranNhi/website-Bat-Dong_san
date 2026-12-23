import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  type NewOtpChallenge,
  type OtpChallengeRecord,
  OtpChallengesRepository,
  type OtpPurpose,
} from './otp-challenges.repository.js';

const SELECT = {
  id: true,
  purpose: true,
  phone: true,
  userId: true,
  codeHash: true,
  expiresAt: true,
  attempts: true,
  createdAt: true,
} as const;

@Injectable()
export class PrismaOtpChallengesRepository extends OtpChallengesRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    super();
  }

  async create(input: NewOtpChallenge): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.otpChallenge.updateMany({
        where: { phone: input.phone, purpose: input.purpose, consumedAt: null, invalidatedAt: null },
        data: { invalidatedAt: input.now },
      }),
      this.prisma.otpChallenge.create({
        data: {
          purpose: input.purpose,
          phone: input.phone,
          userId: input.userId,
          codeHash: input.codeHash,
          expiresAt: input.expiresAt,
          ipAddress: input.ipAddress,
          createdAt: input.now,
        },
      }),
    ]);
  }

  async createdSince(phone: string, since: Date): Promise<Date[]> {
    const rows = await this.prisma.otpChallenge.findMany({
      where: { phone, createdAt: { gte: since } },
      select: { createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => row.createdAt);
  }

  async findActive(phone: string, purpose: OtpPurpose, now: Date): Promise<OtpChallengeRecord | null> {
    return this.prisma.otpChallenge.findFirst({
      where: { phone, purpose, consumedAt: null, invalidatedAt: null, expiresAt: { gt: now } },
      orderBy: { createdAt: 'desc' },
      select: SELECT,
    });
  }

  async claimAttempt(id: string, maxAttempts: number, now: Date): Promise<boolean> {
    // Một câu UPDATE có điều kiện: Postgres khóa dòng, nên các request song song lần lượt giữ lượt và dừng ở maxAttempts.
    const { count } = await this.prisma.otpChallenge.updateMany({
      where: { id, consumedAt: null, invalidatedAt: null, expiresAt: { gt: now }, attempts: { lt: maxAttempts } },
      data: { attempts: { increment: 1 } },
    });
    return count === 1;
  }

  async invalidateIfExhausted(id: string, maxAttempts: number, now: Date): Promise<void> {
    await this.prisma.otpChallenge.updateMany({
      where: { id, invalidatedAt: null, attempts: { gte: maxAttempts } },
      data: { invalidatedAt: now },
    });
  }

  async consume(id: string, now: Date): Promise<boolean> {
    const { count } = await this.prisma.otpChallenge.updateMany({
      where: { id, consumedAt: null, invalidatedAt: null, expiresAt: { gt: now } },
      data: { consumedAt: now },
    });
    return count === 1;
  }
}
