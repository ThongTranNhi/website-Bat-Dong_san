import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import { Prisma } from '../../../generated/prisma/client.js';
import { isRoleCode, PUBLIC_REGISTRATION_ROLE } from '../roles/role-codes.js';
import type { UserAccount } from './user.types.js';
import {
  type NewPendingMember,
  type PhoneMemberInput,
  type ProfileChanges,
  type ProfileUpdateResult,
  UsersRepository,
} from './users.repository.js';

const USER_INCLUDE = {
  profile: { select: { displayName: true, deletionRequestedAt: true } },
  roles: {
    select: {
      role: { select: { code: true, permissions: { select: { permission: { select: { code: true } } } } } },
    },
  },
} satisfies Prisma.UserInclude;

type UserWithRelations = Prisma.UserGetPayload<{ include: typeof USER_INCLUDE }>;

function toUserAccount(user: UserWithRelations): UserAccount {
  return {
    id: user.id,
    email: user.email,
    normalizedEmail: user.normalizedEmail,
    phone: user.phone,
    normalizedPhone: user.normalizedPhone,
    passwordHash: user.passwordHash,
    status: user.status,
    emailVerifiedAt: user.emailVerifiedAt,
    phoneVerifiedAt: user.phoneVerifiedAt,
    lastLoginAt: user.lastLoginAt,
    failedLoginCount: user.failedLoginCount,
    lockedUntil: user.lockedUntil,
    displayName: user.profile?.displayName ?? '',
    deletionRequestedAt: user.profile?.deletionRequestedAt ?? null,
    roles: user.roles.map(({ role }) => role.code).filter(isRoleCode),
    permissions: [
      ...new Set(user.roles.flatMap(({ role }) => role.permissions.map(({ permission }) => permission.code))),
    ].sort(),
  };
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/** Lỗi trùng có liên quan tới cột chứa `fragment` (ví dụ "email", "phone")? */
function violatesUnique(error: unknown, fragment: string): boolean {
  if (!isUniqueViolation(error)) return false;
  const target = (error as Prisma.PrismaClientKnownRequestError).meta?.target;
  const text = Array.isArray(target) ? target.join(',') : typeof target === 'string' ? target : '';
  // Driver adapter có thể không trả target dạng chuỗi: coi như trùng ở bất kỳ cột nào.
  return text === '' || text.toLowerCase().includes(fragment);
}

@Injectable()
export class PrismaUsersRepository extends UsersRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    super();
  }

  async findByNormalizedEmail(normalizedEmail: string): Promise<UserAccount | null> {
    const user = await this.prisma.user.findFirst({
      where: { normalizedEmail, deletedAt: null },
      include: USER_INCLUDE,
    });
    return user ? toUserAccount(user) : null;
  }

  async findById(id: string): Promise<UserAccount | null> {
    const user = await this.prisma.user.findFirst({ where: { id, deletedAt: null }, include: USER_INCLUDE });
    return user ? toUserAccount(user) : null;
  }

  async createPendingMember(input: NewPendingMember): Promise<UserAccount | null> {
    try {
      const user = await this.prisma.$transaction(async (tx) => {
        // Role MEMBER được seed trong migration identity_auth.
        const memberRole = await tx.role.findUniqueOrThrow({ where: { code: PUBLIC_REGISTRATION_ROLE } });
        return tx.user.create({
          data: {
            email: input.email,
            normalizedEmail: input.normalizedEmail,
            passwordHash: input.passwordHash,
            status: 'PENDING_VERIFICATION',
            profile: { create: { displayName: input.displayName } },
            roles: { create: { roleId: memberRole.id } },
            emailVerificationTokens: {
              create: { tokenHash: input.verificationToken.tokenHash, expiresAt: input.verificationToken.expiresAt },
            },
          },
          include: USER_INCLUDE,
        });
      });
      return toUserAccount(user);
    } catch (error) {
      // Trùng normalized_email (kể cả khi hai request chạy đồng thời) được xử lý như "đã tồn tại".
      if (isUniqueViolation(error)) return null;
      throw error;
    }
  }

  async findByNormalizedPhone(normalizedPhone: string): Promise<UserAccount | null> {
    const user = await this.prisma.user.findFirst({
      where: { normalizedPhone, deletedAt: null },
      include: USER_INCLUDE,
    });
    return user ? toUserAccount(user) : null;
  }

  async createPendingPhoneMember(input: PhoneMemberInput): Promise<UserAccount | null> {
    const email = await this.availableEmail(input.normalizedEmail, null);
    try {
      return await this.createPhoneMember(input, email ? input : null);
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      // Trùng số điện thoại: đã tồn tại. Trùng email (đăng ký đồng thời): tạo lại không kèm email.
      if (await this.findByNormalizedPhone(input.normalizedPhone)) return null;
      if (!email) return null;
      try {
        return await this.createPhoneMember(input, null);
      } catch (retryError) {
        if (isUniqueViolation(retryError)) return null;
        throw retryError;
      }
    }
  }

  async replacePendingPhoneMember(userId: string, input: PhoneMemberInput): Promise<boolean> {
    const email = await this.availableEmail(input.normalizedEmail, userId);
    try {
      const { count } = await this.prisma.user.updateMany({
        where: { id: userId, status: 'PENDING_VERIFICATION', phoneVerifiedAt: null, deletedAt: null },
        data: {
          phone: input.phone,
          passwordHash: input.passwordHash,
          email: email ? input.email : null,
          normalizedEmail: email ? input.normalizedEmail : null,
        },
      });
      if (count === 0) return false;
    } catch (error) {
      if (!violatesUnique(error, 'email')) throw error;
      const { count } = await this.prisma.user.updateMany({
        where: { id: userId, status: 'PENDING_VERIFICATION', phoneVerifiedAt: null, deletedAt: null },
        data: { phone: input.phone, passwordHash: input.passwordHash, email: null, normalizedEmail: null },
      });
      // Tài khoản vừa được kích hoạt (hoặc xóa) giữa hai câu lệnh: không đụng tới hồ sơ của tài khoản đó.
      if (count === 0) return false;
    }
    await this.prisma.profile.update({ where: { userId }, data: { displayName: input.displayName } });
    return true;
  }

  async activatePendingPhoneMember(userId: string, at: Date, expectedPasswordHash: string): Promise<boolean> {
    const { count } = await this.prisma.user.updateMany({
      where: {
        id: userId,
        status: 'PENDING_VERIFICATION',
        phoneVerifiedAt: null,
        deletedAt: null,
        passwordHash: expectedPasswordHash,
      },
      data: { phoneVerifiedAt: at, status: 'ACTIVE' },
    });
    return count === 1;
  }

  async recordLogin(userId: string, at: Date): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { lastLoginAt: at, failedLoginCount: 0, lockedUntil: null },
    });
  }

  async recordFailedLogin(userId: string, maxFailures: number, lockUntil: Date): Promise<boolean> {
    await this.prisma.user.update({ where: { id: userId }, data: { failedLoginCount: { increment: 1 } } });
    // Câu UPDATE có điều kiện: chỉ một request khóa tài khoản dù nhiều request sai chạy đồng thời.
    const { count } = await this.prisma.user.updateMany({
      where: { id: userId, failedLoginCount: { gte: maxFailures } },
      data: { failedLoginCount: 0, lockedUntil: lockUntil },
    });
    return count > 0;
  }

  async updatePassword(userId: string, passwordHash: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash, failedLoginCount: 0, lockedUntil: null },
    });
  }

  async updateProfile(userId: string, changes: ProfileChanges): Promise<ProfileUpdateResult> {
    try {
      await this.prisma.$transaction(async (tx) => {
        if (changes.displayName !== undefined) {
          await tx.profile.update({ where: { userId }, data: { displayName: changes.displayName } });
        }
        if (changes.email !== undefined) {
          const current = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { normalizedEmail: true } });
          const next = changes.email;
          if ((next?.normalizedEmail ?? null) !== current.normalizedEmail) {
            await tx.user.update({
              where: { id: userId },
              data: {
                email: next?.email ?? null,
                normalizedEmail: next?.normalizedEmail ?? null,
                emailVerifiedAt: null,
              },
            });
          }
        }
      });
      return 'UPDATED';
    } catch (error) {
      if (violatesUnique(error, 'email')) return 'EMAIL_TAKEN';
      throw error;
    }
  }

  async changePhone(userId: string, phone: string, normalizedPhone: string, at: Date): Promise<boolean> {
    try {
      await this.prisma.user.update({ where: { id: userId }, data: { phone, normalizedPhone, phoneVerifiedAt: at } });
      return true;
    } catch (error) {
      if (isUniqueViolation(error)) return false;
      throw error;
    }
  }

  async requestDeletion(userId: string, at: Date): Promise<void> {
    await this.prisma.profile.updateMany({
      where: { userId, deletionRequestedAt: null },
      data: { deletionRequestedAt: at },
    });
  }

  /** Email còn trống (hoặc đã thuộc chính user `ownerId`)? `false` khi không có email. */
  private async availableEmail(normalizedEmail: string | null, ownerId: string | null): Promise<boolean> {
    if (!normalizedEmail) return false;
    const owner = await this.prisma.user.findFirst({ where: { normalizedEmail }, select: { id: true } });
    return !owner || owner.id === ownerId;
  }

  private async createPhoneMember(input: PhoneMemberInput, withEmail: PhoneMemberInput | null): Promise<UserAccount> {
    const user = await this.prisma.$transaction(async (tx) => {
      const memberRole = await tx.role.findUniqueOrThrow({ where: { code: PUBLIC_REGISTRATION_ROLE } });
      return tx.user.create({
        data: {
          phone: input.phone,
          normalizedPhone: input.normalizedPhone,
          email: withEmail?.email ?? null,
          normalizedEmail: withEmail?.normalizedEmail ?? null,
          passwordHash: input.passwordHash,
          status: 'PENDING_VERIFICATION',
          profile: { create: { displayName: input.displayName } },
          roles: { create: { roleId: memberRole.id } },
        },
        include: USER_INCLUDE,
      });
    });
    return toUserAccount(user);
  }
}
