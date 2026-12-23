import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  type NewOtpChallenge,
  type OtpChallengeRecord,
  OtpChallengesRepository,
  type OtpPurpose,
  type OtpTarget,
} from './otp-challenges.repository.js';

/** Điều kiện lọc theo đích: đúng cột phone hoặc email. */
function targetWhere(target: OtpTarget) {
  return target.channel === 'SMS' ? { phone: target.phone } : { email: target.email };
}

const SELECT = {
  id: true,
  purpose: true,
  phone: true,
  email: true,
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

  async create(input: NewOtpChallenge, cooldownSince: Date): Promise<string | null> {
    const where = targetWhere(input.target);
    const lockKey = `otp-target:${input.target.channel}:${input.target.channel === 'SMS' ? input.target.phone : input.target.email}`;
    return this.prisma.$transaction(async (tx) => {
      // Khóa advisory theo đích, giữ tới hết transaction: yêu cầu đồng thời cho cùng đích xếp hàng, nên đếm + ghi
      // không bị chen ngang (thời gian chờ gửi lại không bị vượt qua bằng request song song).
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`;
      const recent = await tx.otpChallenge.count({ where: { ...where, createdAt: { gt: cooldownSince } } });
      if (recent > 0) return null;
      return this.insert(tx, input);
    });
  }

  private async insert(tx: Pick<PrismaService, 'otpChallenge'>, input: NewOtpChallenge): Promise<string> {
    const created = await tx.otpChallenge.create({
      data: {
        purpose: input.purpose,
        ...targetWhere(input.target),
        userId: input.userId,
        codeHash: input.codeHash,
        expiresAt: input.expiresAt,
        ipAddress: input.ipAddress,
        createdAt: input.now,
      },
      select: { id: true },
    });
    return created.id;
  }

  async supersede(id: string, input: NewOtpChallenge): Promise<void> {
    // Chỉ mã tạo trước mã mới: hai yêu cầu gần như đồng thời không vô hiệu lẫn nhau.
    await this.prisma.otpChallenge.updateMany({
      where: {
        ...targetWhere(input.target),
        purpose: input.purpose,
        userId: input.userId,
        id: { not: id },
        createdAt: { lt: input.now },
        consumedAt: null,
        invalidatedAt: null,
      },
      data: { invalidatedAt: input.now },
    });
  }

  async invalidate(id: string, now: Date): Promise<void> {
    await this.prisma.otpChallenge.updateMany({ where: { id, invalidatedAt: null }, data: { invalidatedAt: now } });
  }

  async latestUserIdFor(target: OtpTarget, purpose: OtpPurpose, since: Date): Promise<string | null> {
    const latest = await this.prisma.otpChallenge.findFirst({
      where: { ...targetWhere(target), purpose, userId: { not: null }, createdAt: { gte: since } },
      orderBy: { createdAt: 'desc' },
      select: { userId: true },
    });
    return latest?.userId ?? null;
  }

  async createdSince(target: OtpTarget, since: Date): Promise<Date[]> {
    const rows = await this.prisma.otpChallenge.findMany({
      where: { ...targetWhere(target), createdAt: { gte: since } },
      select: { createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => row.createdAt);
  }

  async countForUserSince(userId: string, since: Date): Promise<number> {
    return this.prisma.otpChallenge.count({ where: { userId, createdAt: { gte: since } } });
  }

  async countForIpSince(ipAddress: string, since: Date): Promise<number> {
    return this.prisma.otpChallenge.count({ where: { ipAddress, createdAt: { gte: since } } });
  }

  async findActive(target: OtpTarget, purpose: OtpPurpose, now: Date, userId?: string): Promise<OtpChallengeRecord | null> {
    return this.prisma.otpChallenge.findFirst({
      where: {
        ...targetWhere(target),
        purpose,
        ...(userId === undefined ? {} : { userId }),
        consumedAt: null,
        invalidatedAt: null,
        expiresAt: { gt: now },
      },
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
