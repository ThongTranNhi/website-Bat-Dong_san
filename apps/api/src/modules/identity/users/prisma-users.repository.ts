import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import { Prisma } from '../../../generated/prisma/client.js';
import { isRoleCode, PUBLIC_REGISTRATION_ROLE, type RoleCode } from '../roles/role-codes.js';
import type { DemoVerificationStep, UserAccount, UserStatus } from './user.types.js';
import {
  type AdminUserQuery,
  type EmailAddress,
  type EmailMemberInput,
  type NewPendingMember,
  type PhoneMemberInput,
  type ProfileChanges,
  type ProfileUpdateResult,
  UsersRepository,
  type NewStaffAccount,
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
    createdAt: user.createdAt,
    demoRegisteredAt: user.demoRegisteredAt,
    demoEmailVerifiedAt: user.demoEmailVerifiedAt,
    demoIdentityVerifiedAt: user.demoIdentityVerifiedAt,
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

/** Tài khoản còn chờ xác minh, chưa xác minh email lẫn số điện thoại: mới được ghi đè khi đăng ký lại. */
const PENDING_UNVERIFIED = {
  status: 'PENDING_VERIFICATION',
  emailVerifiedAt: null,
  phoneVerifiedAt: null,
  deletedAt: null,
} satisfies Prisma.UserWhereInput;

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/** Lỗi trùng có liên quan tới cột chứa `fragment` (ví dụ "email", "phone")? */
/** Đánh dấu "từ chối" để ROLLBACK transaction nhận email; không phải lỗi hệ thống. */
const CLAIM_REJECTED = Symbol('claim-rejected');

/**
 * Gỡ `normalizedEmail` khỏi tài khoản KHÁC đang giữ nó ở trạng thái CHƯA xác minh. Chỉ gọi khi người nhận email đã
 * chứng minh sở hữu (nhập đúng mã gửi tới email). Không gỡ nếu email đã xác minh ở đó, hoặc nếu đó là định danh duy nhất
 * của tài khoản kia (users_has_identifier_chk). `true` = email đã trống (hoặc vốn trống / đã thuộc chính `exceptUserId`).
 */
async function releaseUnverifiedEmail(tx: Prisma.TransactionClient, normalizedEmail: string, exceptUserId: string): Promise<boolean> {
  const holder = await tx.user.findUnique({ where: { normalizedEmail }, select: { id: true } });
  if (!holder || holder.id === exceptUserId) return true;
  const { count } = await tx.user.updateMany({
    where: { id: holder.id, normalizedEmail, emailVerifiedAt: null, normalizedPhone: { not: null } },
    data: { email: null, normalizedEmail: null },
  });
  return count === 1;
}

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

  async listForAdmin(query: AdminUserQuery): Promise<{ items: UserAccount[]; total: number }> {
    const q = query.q?.trim();
    const digits = q?.replace(/\D/g, '');
    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
      ...(query.role ? { roles: { some: { role: { code: query.role } } } } : {}),
      ...(q
        ? {
            OR: [
              { normalizedEmail: { contains: q.toLowerCase() } },
              { profile: { displayName: { contains: q, mode: 'insensitive' } } },
              ...(digits && digits.length >= 3 ? [{ normalizedPhone: { contains: digits.replace(/^0/, '') } }] : []),
            ],
          }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        include: USER_INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);
    return { items: rows.map(toUserAccount), total };
  }

  async setStatus(userId: string, from: UserStatus, to: UserStatus): Promise<boolean> {
    const { count } = await this.prisma.user.updateMany({ where: { id: userId, status: from, deletedAt: null }, data: { status: to } });
    return count === 1;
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

  async createStaffAccount(input: NewStaffAccount): Promise<UserAccount | null> {
    try {
      const user = await this.prisma.$transaction(async (tx) => {
        const role = await tx.role.findUniqueOrThrow({ where: { code: input.role } });
        return tx.user.create({
          data: {
            email: input.email,
            normalizedEmail: input.normalizedEmail,
            phone: input.phone,
            normalizedPhone: input.normalizedPhone,
            passwordHash: input.passwordHash,
            status: 'ACTIVE',
            emailVerifiedAt: input.at,
            profile: { create: { displayName: input.displayName } },
            roles: { create: { roleId: role.id, assignedById: input.createdById } },
          },
          include: USER_INCLUDE,
        });
      });
      return toUserAccount(user);
    } catch (error) {
      if (isUniqueViolation(error)) return null;
      throw error;
    }
  }

  async replaceRoles(userId: string, expected: readonly RoleCode[], next: RoleCode, assignedById: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      // Khóa dòng user để hai lần đổi role đồng thời không cùng đọc một trạng thái cũ.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      const current = await tx.userRole.findMany({ where: { userId }, select: { role: { select: { code: true } } } });
      const codes = current.map((row) => row.role.code).sort();
      if (codes.join(',') !== [...expected].sort().join(',')) return false;
      const role = await tx.role.findUniqueOrThrow({ where: { code: next } });
      await tx.userRole.deleteMany({ where: { userId } });
      await tx.userRole.create({ data: { userId, roleId: role.id, assignedById } });
      return true;
    });
  }

  async createPendingEmailMember(input: EmailMemberInput): Promise<UserAccount | null> {
    try {
      const user = await this.prisma.$transaction(async (tx) => {
        const memberRole = await tx.role.findUniqueOrThrow({ where: { code: PUBLIC_REGISTRATION_ROLE } });
        return tx.user.create({
          data: {
            email: input.email,
            normalizedEmail: input.normalizedEmail,
            phone: input.phone,
            normalizedPhone: input.normalizedPhone,
            passwordHash: input.passwordHash,
            status: 'PENDING_VERIFICATION',
            profile: { create: { displayName: input.displayName } },
            roles: { create: { roleId: memberRole.id } },
          },
          include: USER_INCLUDE,
        });
      });
      return toUserAccount(user);
    } catch (error) {
      if (isUniqueViolation(error)) return null;
      throw error;
    }
  }

  async replacePendingMember(userId: string, input: EmailMemberInput): Promise<boolean> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.user.updateMany({
          where: { ...PENDING_UNVERIFIED, id: userId },
          data: {
            email: input.email,
            normalizedEmail: input.normalizedEmail,
            phone: input.phone,
            normalizedPhone: input.normalizedPhone,
            passwordHash: input.passwordHash,
          },
        });
        if (count === 0) return false;
        await tx.profile.update({ where: { userId }, data: { displayName: input.displayName } });
        return true;
      });
    } catch (error) {
      if (isUniqueViolation(error)) return false;
      throw error;
    }
  }

  async activatePendingEmailMember(userId: string, at: Date, expectedPasswordHash: string, claim?: EmailAddress): Promise<boolean> {
    if (!claim) {
      const { count } = await this.prisma.user.updateMany({
        where: { ...PENDING_UNVERIFIED, id: userId, passwordHash: expectedPasswordHash, normalizedEmail: { not: null } },
        data: { emailVerifiedAt: at, status: 'ACTIVE' },
      });
      return count === 1;
    }
    return this.inClaimTransaction(async (tx) => {
      if (!(await releaseUnverifiedEmail(tx, claim.normalizedEmail, userId))) return false;
      const { count } = await tx.user.updateMany({
        where: { ...PENDING_UNVERIFIED, id: userId, passwordHash: expectedPasswordHash, normalizedEmail: null },
        data: { email: claim.email, normalizedEmail: claim.normalizedEmail, emailVerifiedAt: at, status: 'ACTIVE' },
      });
      return count === 1;
    });
  }

  async claimEmail(userId: string, address: EmailAddress, at: Date): Promise<boolean> {
    return this.inClaimTransaction(async (tx) => {
      if (!(await releaseUnverifiedEmail(tx, address.normalizedEmail, userId))) return false;
      const { count } = await tx.user.updateMany({
        where: { id: userId, deletedAt: null },
        data: { email: address.email, normalizedEmail: address.normalizedEmail, emailVerifiedAt: at },
      });
      return count === 1;
    });
  }

  /**
   * Chạy `work` trong transaction; `work` trả `false` thì ROLLBACK mọi thay đổi (kể cả email đã gỡ khỏi tài khoản khác).
   * Trùng unique (hai người cùng nhận một email đồng thời) cũng trả `false`.
   */
  private async inClaimTransaction(work: (tx: Prisma.TransactionClient) => Promise<boolean>): Promise<boolean> {
    try {
      await this.prisma.$transaction(async (tx) => {
        if (!(await work(tx))) throw CLAIM_REJECTED;
      });
      return true;
    } catch (error) {
      if (error === CLAIM_REJECTED || violatesUnique(error, 'email')) return false;
      throw error;
    }
  }

  async activateDemoMember(userId: string, at: Date, expectedPasswordHash: string): Promise<boolean> {
    const { count } = await this.prisma.user.updateMany({
      where: { ...PENDING_UNVERIFIED, id: userId, passwordHash: expectedPasswordHash },
      data: { status: 'ACTIVE', demoRegisteredAt: at },
    });
    return count === 1;
  }

  async completeDemoVerification(userId: string, step: DemoVerificationStep, at: Date): Promise<void> {
    // Chỉ ghi lần đầu: lặp lại không đổi thời điểm hoàn thành.
    const field = step === 'EMAIL' ? 'demoEmailVerifiedAt' : 'demoIdentityVerifiedAt';
    await this.prisma.user.updateMany({ where: { id: userId, deletedAt: null, [field]: null }, data: { [field]: at } });
  }

  async markEmailVerified(userId: string, normalizedEmail: string, at: Date): Promise<boolean> {
    const { count } = await this.prisma.user.updateMany({
      where: { id: userId, normalizedEmail, deletedAt: null },
      data: { emailVerifiedAt: at },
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
    await this.prisma.$transaction(async (tx) => {
      if (changes.displayName !== undefined) {
        await tx.profile.update({ where: { userId }, data: { displayName: changes.displayName } });
      }
      if (changes.email === null) {
        // Chỉ gỡ khi còn số đã xác minh (tài khoản ACTIVE phải giữ một định danh đã xác minh: users_verified_when_active_chk).
        await tx.user.updateMany({
          where: { id: userId, phoneVerifiedAt: { not: null }, normalizedPhone: { not: null } },
          data: { email: null, normalizedEmail: null, emailVerifiedAt: null },
        });
      }
    });
    return 'UPDATED';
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
