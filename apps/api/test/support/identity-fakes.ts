import { randomUUID } from 'node:crypto';
import type { RoleCode } from '../../src/modules/identity/roles/role-codes.js';
import { RolesRepository, type RoleWithPermissions } from '../../src/modules/identity/roles/roles.repository.js';
import type { SessionRecord, SessionRevokeReason } from '../../src/modules/identity/sessions/session.types.js';
import {
  type NewSession,
  type SessionRotation,
  SessionsRepository,
} from '../../src/modules/identity/sessions/sessions.repository.js';
import { Clock } from '../../src/modules/identity/shared/clock.js';
import {
  type DeliverySettlement,
  EmailDeliveriesRepository,
  type EmailDeliveryEntry,
  type QuotaWindow,
} from '../../src/modules/identity/email/email-deliveries.repository.js';
import {
  type AuthEmail,
  EmailSender,
  type EmailSendResult,
  type OtpEmailPurpose,
} from '../../src/modules/identity/shared/email-sender.js';
import { SecurityAuditLog, type SecurityEvent } from '../../src/modules/identity/shared/security-audit.js';
import type { DemoVerificationStep, UserAccount, UserStatus } from '../../src/modules/identity/users/user.types.js';
import {
  type AdminUserQuery,
  type EmailAddress,
  type EmailMemberInput,
  type NewPendingMember,
  type NewStaffAccount,
  type PhoneMemberInput,
  type ProfileChanges,
  type ProfileUpdateResult,
  UsersRepository,
} from '../../src/modules/identity/users/users.repository.js';
import {
  type NewOtpChallenge,
  type OtpChallengeRecord,
  OtpChallengesRepository,
  type OtpPurpose,
  type OtpTarget,
} from '../../src/modules/identity/otp/otp-challenges.repository.js';
import { type AuthSms, SmsSender } from '../../src/modules/identity/shared/sms-sender.js';
import {
  EmailVerificationTokenRepository,
  type NewOneTimeToken,
  type OneTimeTokenRecord,
  PasswordResetTokenRepository,
} from '../../src/modules/identity/verification/one-time-token.repository.js';

// Test double in-memory cho các port của Identity. Mô phỏng đúng các ràng buộc mà bản Prisma
// phải đảm bảo: email duy nhất, token dùng một lần, rotate có điều kiện. Không chạm database.

interface StoredToken extends OneTimeTokenRecord {
  tokenHash: string;
}

interface StoredOtp extends OtpChallengeRecord {
  consumedAt: Date | null;
  invalidatedAt: Date | null;
  ipAddress: string | null;
}

function matchesTarget(challenge: StoredOtp, target: OtpTarget): boolean {
  return target.channel === 'SMS' ? challenge.phone === target.phone : challenge.email === target.email;
}

/** Tài khoản chờ xác minh, chưa xác minh email lẫn số (giống điều kiện PENDING_UNVERIFIED của bản Prisma). */
function isPendingUnverified(user: UserAccount): boolean {
  return user.status === 'PENDING_VERIFICATION' && !user.emailVerifiedAt && !user.phoneVerifiedAt;
}

/**
 * Ràng buộc CHECK của bảng users trên DB thật (users_has_identifier_chk, users_verified_when_active_chk).
 * Bản fake kiểm tra sau mỗi thay đổi, để test bắt được lỗi mà chỉ DB thật mới báo.
 */
function assertUserInvariants(user: UserAccount): void {
  if (!user.normalizedEmail && !user.normalizedPhone) throw new Error('users_has_identifier_chk');
  if (user.status === 'ACTIVE' && !user.emailVerifiedAt && !user.phoneVerifiedAt && !user.demoRegisteredAt) {
    throw new Error('users_verified_when_active_chk');
  }
}

/** Giá trị mặc định cho các trường mới của UserAccount. */
const ACCOUNT_DEFAULTS = {
  email: null,
  normalizedEmail: null,
  phone: null,
  normalizedPhone: null,
  phoneVerifiedAt: null,
  createdAt: new Date('2026-11-28T00:00:00.000Z'),
  demoRegisteredAt: null,
  demoEmailVerifiedAt: null,
  demoIdentityVerifiedAt: null,
  failedLoginCount: 0,
  lockedUntil: null,
  deletionRequestedAt: null,
} satisfies Partial<UserAccount>;

export class FakeClock extends Clock {
  constructor(private current = new Date('2026-11-28T00:00:00.000Z')) {
    super();
  }

  now(): Date {
    return new Date(this.current);
  }

  advanceMinutes(minutes: number): void {
    this.current = new Date(this.current.getTime() + minutes * 60_000);
  }

  advanceSeconds(seconds: number): void {
    this.current = new Date(this.current.getTime() + seconds * 1000);
  }

  advanceDays(days: number): void {
    this.advanceMinutes(days * 24 * 60);
  }
}

export class InMemoryIdentityStore {
  readonly users = new Map<string, UserAccount>();
  readonly sessions = new Map<string, SessionRecord>();
  readonly verificationTokens = new Map<string, StoredToken>();
  readonly resetTokens = new Map<string, StoredToken>();
  readonly otpChallenges = new Map<string, StoredOtp>();

  /** Thêm user trực tiếp (ví dụ nhân viên, admin) cho test phân quyền. */
  seedUser(input: Partial<UserAccount> & { email: string; passwordHash: string }): UserAccount {
    const user: UserAccount = {
      ...ACCOUNT_DEFAULTS,
      id: randomUUID(),
      normalizedEmail: input.email.toLowerCase(),
      status: 'ACTIVE' as UserStatus,
      emailVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
      lastLoginAt: null,
      displayName: 'Seeded user',
      roles: ['MEMBER'] as RoleCode[],
      permissions: [],
      ...input,
    };
    this.users.set(user.id, user);
    return user;
  }

  setStatus(userId: string, status: UserStatus): void {
    const user = this.users.get(userId);
    if (user) this.users.set(userId, { ...user, status });
  }
}

function copy<T extends object>(value: T): T {
  return structuredClone(value);
}

export class InMemoryUsersRepository extends UsersRepository {
  constructor(private readonly store: InMemoryIdentityStore) {
    super();
  }

  async findByNormalizedEmail(normalizedEmail: string): Promise<UserAccount | null> {
    const user = [...this.store.users.values()].find((candidate) => candidate.normalizedEmail === normalizedEmail);
    return user ? copy(user) : null;
  }

  async findById(id: string): Promise<UserAccount | null> {
    const user = this.store.users.get(id);
    return user ? copy(user) : null;
  }

  async listForAdmin(query: AdminUserQuery): Promise<{ items: UserAccount[]; total: number }> {
    const q = query.q?.trim().toLowerCase();
    const matches = [...this.store.users.values()]
      .filter((user) => !query.status || user.status === query.status)
      .filter((user) => !query.role || user.roles.includes(query.role))
      .filter((user) => !q || [user.normalizedEmail ?? '', user.displayName.toLowerCase(), user.normalizedPhone ?? ''].some((value) => value.includes(q)))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || a.id.localeCompare(b.id));
    const start = (query.page - 1) * query.pageSize;
    return { items: matches.slice(start, start + query.pageSize).map(copy), total: matches.length };
  }

  async setStatus(userId: string, from: UserStatus, to: UserStatus): Promise<boolean> {
    const user = this.store.users.get(userId);
    if (!user || user.status !== from) return false;
    user.status = to;
    assertUserInvariants(user);
    return true;
  }

  async createStaffAccount(input: NewStaffAccount): Promise<UserAccount | null> {
    const taken = [...this.store.users.values()].some(
      (user) => user.normalizedEmail === input.normalizedEmail || (input.normalizedPhone !== null && user.normalizedPhone === input.normalizedPhone),
    );
    if (taken) return null;
    const user: UserAccount = {
      ...ACCOUNT_DEFAULTS,
      id: randomUUID(),
      email: input.email,
      normalizedEmail: input.normalizedEmail,
      phone: input.phone,
      normalizedPhone: input.normalizedPhone,
      passwordHash: input.passwordHash,
      status: 'ACTIVE',
      emailVerifiedAt: input.at,
      lastLoginAt: null,
      displayName: input.displayName,
      roles: [input.role],
      permissions: [],
      createdAt: input.at,
    };
    assertUserInvariants(user);
    this.store.users.set(user.id, user);
    return copy(user);
  }

  async replaceRoles(userId: string, expected: readonly RoleCode[], next: RoleCode): Promise<boolean> {
    const user = this.store.users.get(userId);
    if (!user || [...user.roles].sort().join(',') !== [...expected].sort().join(',')) return false;
    user.roles = [next];
    return true;
  }

  async createPendingMember(input: NewPendingMember): Promise<UserAccount | null> {
    if (await this.findByNormalizedEmail(input.normalizedEmail)) return null;
    const user: UserAccount = {
      ...ACCOUNT_DEFAULTS,
      id: randomUUID(),
      email: input.email,
      normalizedEmail: input.normalizedEmail,
      passwordHash: input.passwordHash,
      status: 'PENDING_VERIFICATION',
      emailVerifiedAt: null,
      lastLoginAt: null,
      displayName: input.displayName,
      roles: ['MEMBER'],
      permissions: [],
    };
    this.store.users.set(user.id, user);
    const tokenId = randomUUID();
    this.store.verificationTokens.set(tokenId, {
      id: tokenId,
      userId: user.id,
      tokenHash: input.verificationToken.tokenHash,
      expiresAt: input.verificationToken.expiresAt,
      usedAt: null,
      revokedAt: null,
    });
    return copy(user);
  }

  async findByNormalizedPhone(normalizedPhone: string): Promise<UserAccount | null> {
    const user = [...this.store.users.values()].find((candidate) => candidate.normalizedPhone === normalizedPhone);
    return user ? copy(user) : null;
  }

  async createPendingPhoneMember(input: PhoneMemberInput): Promise<UserAccount | null> {
    if (await this.findByNormalizedPhone(input.normalizedPhone)) return null;
    const emailFree = input.normalizedEmail !== null && !(await this.findByNormalizedEmail(input.normalizedEmail));
    const user: UserAccount = {
      ...ACCOUNT_DEFAULTS,
      id: randomUUID(),
      phone: input.phone,
      normalizedPhone: input.normalizedPhone,
      email: emailFree ? input.email : null,
      normalizedEmail: emailFree ? input.normalizedEmail : null,
      passwordHash: input.passwordHash,
      status: 'PENDING_VERIFICATION',
      emailVerifiedAt: null,
      lastLoginAt: null,
      displayName: input.displayName,
      roles: ['MEMBER'],
      permissions: [],
    };
    this.store.users.set(user.id, user);
    return copy(user);
  }

  async replacePendingPhoneMember(userId: string, input: PhoneMemberInput): Promise<boolean> {
    const user = this.store.users.get(userId);
    if (!user || user.status !== 'PENDING_VERIFICATION' || user.phoneVerifiedAt) return false;
    const owner = input.normalizedEmail ? await this.findByNormalizedEmail(input.normalizedEmail) : null;
    const emailFree = input.normalizedEmail !== null && (!owner || owner.id === userId);
    Object.assign(user, {
      phone: input.phone,
      passwordHash: input.passwordHash,
      displayName: input.displayName,
      email: emailFree ? input.email : null,
      normalizedEmail: emailFree ? input.normalizedEmail : null,
    });
    return true;
  }

  async activatePendingPhoneMember(userId: string, at: Date, expectedPasswordHash: string): Promise<boolean> {
    const user = this.store.users.get(userId);
    if (!user || user.status !== 'PENDING_VERIFICATION' || user.phoneVerifiedAt) return false;
    if (user.passwordHash !== expectedPasswordHash) return false;
    Object.assign(user, { phoneVerifiedAt: at, status: 'ACTIVE' });
    return true;
  }

  async createPendingEmailMember(input: EmailMemberInput): Promise<UserAccount | null> {
    if (input.normalizedEmail && (await this.findByNormalizedEmail(input.normalizedEmail))) return null;
    if (input.normalizedPhone && (await this.findByNormalizedPhone(input.normalizedPhone))) return null;
    const user: UserAccount = {
      ...ACCOUNT_DEFAULTS,
      id: randomUUID(),
      email: input.email,
      normalizedEmail: input.normalizedEmail,
      phone: input.phone,
      normalizedPhone: input.normalizedPhone,
      passwordHash: input.passwordHash,
      status: 'PENDING_VERIFICATION',
      emailVerifiedAt: null,
      lastLoginAt: null,
      displayName: input.displayName,
      roles: ['MEMBER'],
      permissions: [],
    };
    this.store.users.set(user.id, user);
    return copy(user);
  }

  async replacePendingMember(userId: string, input: EmailMemberInput): Promise<boolean> {
    const user = this.store.users.get(userId);
    if (!user || !isPendingUnverified(user)) return false;
    const emailOwner = input.normalizedEmail ? await this.findByNormalizedEmail(input.normalizedEmail) : null;
    const phoneOwner = input.normalizedPhone ? await this.findByNormalizedPhone(input.normalizedPhone) : null;
    if ((emailOwner && emailOwner.id !== userId) || (phoneOwner && phoneOwner.id !== userId)) return false;
    Object.assign(user, {
      email: input.email,
      normalizedEmail: input.normalizedEmail,
      phone: input.phone,
      normalizedPhone: input.normalizedPhone,
      passwordHash: input.passwordHash,
      displayName: input.displayName,
    });
    return true;
  }

  async activatePendingEmailMember(userId: string, at: Date, expectedPasswordHash: string, claim?: EmailAddress): Promise<boolean> {
    const user = this.store.users.get(userId);
    if (!user || !isPendingUnverified(user) || user.passwordHash !== expectedPasswordHash) return false;
    if (!claim) {
      if (!user.normalizedEmail) return false;
      Object.assign(user, { emailVerifiedAt: at, status: 'ACTIVE' });
      return true;
    }
    if (user.normalizedEmail || !this.canRelease(claim.normalizedEmail, userId)) return false;
    this.release(claim.normalizedEmail, userId);
    Object.assign(user, { email: claim.email, normalizedEmail: claim.normalizedEmail, emailVerifiedAt: at, status: 'ACTIVE' });
    assertUserInvariants(user);
    return true;
  }

  async claimEmail(userId: string, address: EmailAddress, at: Date): Promise<boolean> {
    const user = this.store.users.get(userId);
    if (!user || !this.canRelease(address.normalizedEmail, userId)) return false;
    this.release(address.normalizedEmail, userId);
    Object.assign(user, { email: address.email, normalizedEmail: address.normalizedEmail, emailVerifiedAt: at });
    assertUserInvariants(user);
    return true;
  }

  /** Như releaseUnverifiedEmail của bản Prisma: chỉ gỡ email CHƯA xác minh khỏi tài khoản khác còn số điện thoại. */
  private canRelease(normalizedEmail: string, exceptUserId: string): boolean {
    const holder = [...this.store.users.values()].find((candidate) => candidate.normalizedEmail === normalizedEmail);
    return !holder || holder.id === exceptUserId || (!holder.emailVerifiedAt && holder.normalizedPhone !== null);
  }

  private release(normalizedEmail: string, exceptUserId: string): void {
    const holder = [...this.store.users.values()].find((candidate) => candidate.normalizedEmail === normalizedEmail);
    if (holder && holder.id !== exceptUserId) Object.assign(holder, { email: null, normalizedEmail: null });
  }

  async activateDemoMember(userId: string, at: Date, expectedPasswordHash: string): Promise<boolean> {
    const user = this.store.users.get(userId);
    if (!user || !isPendingUnverified(user) || user.passwordHash !== expectedPasswordHash) return false;
    Object.assign(user, { status: 'ACTIVE', demoRegisteredAt: at });
    assertUserInvariants(user);
    return true;
  }

  async completeDemoVerification(userId: string, step: DemoVerificationStep, at: Date): Promise<void> {
    const user = this.store.users.get(userId);
    if (!user) return;
    if (step === 'EMAIL') user.demoEmailVerifiedAt ??= at;
    else user.demoIdentityVerifiedAt ??= at;
  }

  async markEmailVerified(userId: string, normalizedEmail: string, at: Date): Promise<boolean> {
    const user = this.store.users.get(userId);
    if (!user || user.normalizedEmail !== normalizedEmail) return false;
    user.emailVerifiedAt = at;
    return true;
  }

  async recordLogin(userId: string, at: Date): Promise<void> {
    const user = this.store.users.get(userId);
    if (user) Object.assign(user, { lastLoginAt: at, failedLoginCount: 0, lockedUntil: null });
  }

  async recordFailedLogin(userId: string, maxFailures: number, lockUntil: Date): Promise<boolean> {
    const user = this.store.users.get(userId);
    if (!user) return false;
    user.failedLoginCount += 1;
    if (user.failedLoginCount < maxFailures) return false;
    Object.assign(user, { failedLoginCount: 0, lockedUntil: lockUntil });
    return true;
  }

  async updatePassword(userId: string, passwordHash: string): Promise<void> {
    const user = this.store.users.get(userId);
    if (user) Object.assign(user, { passwordHash, failedLoginCount: 0, lockedUntil: null });
  }

  async updateProfile(userId: string, changes: ProfileChanges): Promise<ProfileUpdateResult> {
    const user = this.store.users.get(userId);
    if (!user) return 'UPDATED';
    if (changes.displayName !== undefined) user.displayName = changes.displayName;
    if (changes.email === null && user.phoneVerifiedAt && user.normalizedPhone) {
      Object.assign(user, { email: null, normalizedEmail: null, emailVerifiedAt: null });
    }
    assertUserInvariants(user);
    return 'UPDATED';
  }

  async changePhone(userId: string, phone: string, normalizedPhone: string, at: Date): Promise<boolean> {
    const owner = await this.findByNormalizedPhone(normalizedPhone);
    if (owner && owner.id !== userId) return false;
    const user = this.store.users.get(userId);
    if (user) Object.assign(user, { phone, normalizedPhone, phoneVerifiedAt: at });
    return true;
  }

  async requestDeletion(userId: string, at: Date): Promise<void> {
    const user = this.store.users.get(userId);
    if (user && !user.deletionRequestedAt) user.deletionRequestedAt = at;
  }
}

export class InMemoryOtpChallengesRepository extends OtpChallengesRepository {
  constructor(private readonly store: InMemoryIdentityStore) {
    super();
  }

  async create(input: NewOtpChallenge, cooldownSince: Date): Promise<string | null> {
    // Kiểm tra và ghi không có await xen giữa: nguyên tử như khóa advisory ở Postgres.
    for (const challenge of this.store.otpChallenges.values()) {
      const sameTarget = input.target.channel === 'SMS' ? challenge.phone === input.target.phone : challenge.email === input.target.email;
      if (sameTarget && challenge.createdAt > cooldownSince) return null;
    }
    const id = randomUUID();
    this.store.otpChallenges.set(id, {
      id,
      purpose: input.purpose,
      phone: input.target.channel === 'SMS' ? input.target.phone : null,
      email: input.target.channel === 'EMAIL' ? input.target.email : null,
      userId: input.userId,
      codeHash: input.codeHash,
      expiresAt: input.expiresAt,
      attempts: 0,
      createdAt: input.now,
      consumedAt: null,
      invalidatedAt: null,
      ipAddress: input.ipAddress,
    });
    return id;
  }

  async supersede(id: string, input: NewOtpChallenge): Promise<void> {
    for (const challenge of this.store.otpChallenges.values()) {
      if (
        challenge.id !== id &&
        matchesTarget(challenge, input.target) &&
        challenge.purpose === input.purpose &&
        challenge.userId === input.userId &&
        challenge.createdAt < input.now &&
        !challenge.consumedAt &&
        !challenge.invalidatedAt
      ) {
        challenge.invalidatedAt = input.now;
      }
    }
  }

  async invalidate(id: string, now: Date): Promise<void> {
    const challenge = this.store.otpChallenges.get(id);
    if (challenge && !challenge.invalidatedAt) challenge.invalidatedAt = now;
  }

  async latestUserIdFor(target: OtpTarget, purpose: OtpPurpose, since: Date): Promise<string | null> {
    const matches = [...this.store.otpChallenges.values()]
      .filter((c) => matchesTarget(c, target) && c.purpose === purpose && c.userId !== null && c.createdAt >= since)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return matches[0]?.userId ?? null;
  }

  async countForUserSince(userId: string, since: Date): Promise<number> {
    return [...this.store.otpChallenges.values()].filter((challenge) => challenge.userId === userId && challenge.createdAt >= since).length;
  }

  async countForIpSince(ipAddress: string, since: Date): Promise<number> {
    return [...this.store.otpChallenges.values()].filter((challenge) => challenge.ipAddress === ipAddress && challenge.createdAt >= since)
      .length;
  }

  async createdSince(target: OtpTarget, since: Date): Promise<Date[]> {
    return [...this.store.otpChallenges.values()]
      .filter((challenge) => matchesTarget(challenge, target) && challenge.createdAt >= since)
      .map((challenge) => challenge.createdAt)
      .sort((a, b) => b.getTime() - a.getTime());
  }

  async findActive(target: OtpTarget, purpose: OtpPurpose, now: Date, userId?: string): Promise<OtpChallengeRecord | null> {
    const active = [...this.store.otpChallenges.values()]
      .filter(
        (challenge) =>
          matchesTarget(challenge, target) &&
          challenge.purpose === purpose &&
          (userId === undefined || challenge.userId === userId) &&
          !challenge.consumedAt &&
          !challenge.invalidatedAt &&
          challenge.expiresAt > now,
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
    if (!active) return null;
    const { consumedAt: _consumed, invalidatedAt: _invalidated, ipAddress: _ip, ...record } = active;
    return copy(record);
  }

  async claimAttempt(id: string, maxAttempts: number, now: Date): Promise<boolean> {
    const challenge = this.store.otpChallenges.get(id);
    if (!challenge || challenge.consumedAt || challenge.invalidatedAt || challenge.expiresAt <= now) return false;
    if (challenge.attempts >= maxAttempts) return false;
    challenge.attempts += 1;
    return true;
  }

  async invalidateIfExhausted(id: string, maxAttempts: number, now: Date): Promise<void> {
    const challenge = this.store.otpChallenges.get(id);
    if (challenge && challenge.attempts >= maxAttempts && !challenge.invalidatedAt) challenge.invalidatedAt = now;
  }

  async consume(id: string, now: Date): Promise<boolean> {
    const challenge = this.store.otpChallenges.get(id);
    if (!challenge || challenge.consumedAt || challenge.invalidatedAt || challenge.expiresAt <= now) return false;
    challenge.consumedAt = now;
    return true;
  }
}

/** Ghi lại SMS thay vì gửi; test lấy mã OTP rõ từ đây. */
export class FakeSmsSender extends SmsSender {
  readonly sent: AuthSms[] = [];

  async send(message: AuthSms): Promise<void> {
    this.sent.push(message);
  }

  lastCodeFor(to: string, purpose?: OtpPurpose): string {
    const message = [...this.sent]
      .reverse()
      .find((candidate) => candidate.type === 'OTP' && candidate.to === to && (!purpose || candidate.purpose === purpose));
    if (!message || message.type !== 'OTP') throw new Error(`No OTP SMS sent to ${to}`);
    return message.code;
  }
}

export class InMemorySessionsRepository extends SessionsRepository {
  constructor(private readonly store: InMemoryIdentityStore) {
    super();
  }

  async create(input: NewSession): Promise<SessionRecord> {
    const session: SessionRecord = {
      id: randomUUID(),
      userId: input.userId,
      refreshTokenHash: input.refreshTokenHash,
      tokenFamily: input.tokenFamily,
      userAgent: input.userAgent,
      ipAddress: input.ipAddress,
      lastUsedAt: input.now,
      expiresAt: input.expiresAt,
      revokedAt: null,
      revokedReason: null,
      createdAt: input.now,
    };
    this.store.sessions.set(session.id, session);
    return copy(session);
  }

  async findById(id: string): Promise<SessionRecord | null> {
    const session = this.store.sessions.get(id);
    return session ? copy(session) : null;
  }

  async findByRefreshTokenHash(refreshTokenHash: string): Promise<SessionRecord | null> {
    const session = [...this.store.sessions.values()].find((candidate) => candidate.refreshTokenHash === refreshTokenHash);
    return session ? copy(session) : null;
  }

  async rotate(currentSessionId: string, next: SessionRotation): Promise<SessionRecord | null> {
    const current = this.store.sessions.get(currentSessionId);
    if (!current || current.revokedAt) return null;
    current.revokedAt = next.now;
    current.revokedReason = 'ROTATED';
    return this.create({
      userId: current.userId,
      tokenFamily: current.tokenFamily,
      refreshTokenHash: next.refreshTokenHash,
      expiresAt: next.expiresAt,
      userAgent: next.userAgent,
      ipAddress: next.ipAddress,
      now: next.now,
    });
  }

  private revokeWhere(predicate: (session: SessionRecord) => boolean, reason: SessionRevokeReason, now: Date): number {
    let count = 0;
    for (const session of this.store.sessions.values()) {
      if (!session.revokedAt && predicate(session)) {
        session.revokedAt = now;
        session.revokedReason = reason;
        count += 1;
      }
    }
    return count;
  }

  async revokeFamily(tokenFamily: string, reason: SessionRevokeReason, now: Date): Promise<number> {
    return this.revokeWhere((session) => session.tokenFamily === tokenFamily, reason, now);
  }

  async revokeAllForUser(userId: string, reason: SessionRevokeReason, now: Date): Promise<number> {
    return this.revokeWhere((session) => session.userId === userId, reason, now);
  }

  async listActiveForUser(userId: string, now: Date): Promise<SessionRecord[]> {
    return [...this.store.sessions.values()]
      .filter((session) => session.userId === userId && !session.revokedAt && session.expiresAt > now)
      .map(copy);
  }
}

function replaceToken(tokens: Map<string, StoredToken>, input: NewOneTimeToken): void {
  for (const token of tokens.values()) {
    if (token.userId === input.userId && !token.usedAt && !token.revokedAt) token.revokedAt = input.now;
  }
  const id = randomUUID();
  tokens.set(id, { id, userId: input.userId, tokenHash: input.tokenHash, expiresAt: input.expiresAt, usedAt: null, revokedAt: null });
}

function findByHash(tokens: Map<string, StoredToken>, tokenHash: string): OneTimeTokenRecord | null {
  const token = [...tokens.values()].find((candidate) => candidate.tokenHash === tokenHash);
  if (!token) return null;
  const { tokenHash: _hash, ...record } = token;
  return copy(record);
}

/** Đánh dấu token đã dùng nếu còn hợp lệ; trả token nếu thành công. */
function consume(tokens: Map<string, StoredToken>, tokenId: string, now: Date): StoredToken | null {
  const token = tokens.get(tokenId);
  if (!token || token.usedAt || token.revokedAt || token.expiresAt <= now) return null;
  token.usedAt = now;
  return token;
}

export class InMemoryEmailVerificationTokenRepository extends EmailVerificationTokenRepository {
  constructor(private readonly store: InMemoryIdentityStore) {
    super();
  }

  async replaceToken(input: NewOneTimeToken): Promise<void> {
    replaceToken(this.store.verificationTokens, input);
  }

  async findByHash(tokenHash: string): Promise<OneTimeTokenRecord | null> {
    return findByHash(this.store.verificationTokens, tokenHash);
  }

  async consumeAndVerifyUser(tokenId: string, now: Date): Promise<boolean> {
    const token = consume(this.store.verificationTokens, tokenId, now);
    if (!token) return false;
    const user = this.store.users.get(token.userId);
    if (user && user.status === 'PENDING_VERIFICATION') {
      user.status = 'ACTIVE';
      user.emailVerifiedAt = now;
    }
    return true;
  }
}

export class InMemoryPasswordResetTokenRepository extends PasswordResetTokenRepository {
  constructor(private readonly store: InMemoryIdentityStore) {
    super();
  }

  async replaceToken(input: NewOneTimeToken): Promise<void> {
    replaceToken(this.store.resetTokens, input);
  }

  async findByHash(tokenHash: string): Promise<OneTimeTokenRecord | null> {
    return findByHash(this.store.resetTokens, tokenHash);
  }

  async consumeAndResetPassword(tokenId: string, passwordHash: string, now: Date): Promise<boolean> {
    const token = consume(this.store.resetTokens, tokenId, now);
    if (!token) return false;
    const user = this.store.users.get(token.userId);
    if (user) user.passwordHash = passwordHash;
    for (const other of this.store.resetTokens.values()) {
      if (other.userId === token.userId && !other.usedAt && !other.revokedAt) other.revokedAt = now;
    }
    for (const session of this.store.sessions.values()) {
      if (session.userId === token.userId && !session.revokedAt) {
        session.revokedAt = now;
        session.revokedReason = 'PASSWORD_RESET';
      }
    }
    return true;
  }
}

export class InMemoryRolesRepository extends RolesRepository {
  async listWithPermissions(): Promise<RoleWithPermissions[]> {
    return [
      { code: 'MEMBER', name: 'Thành viên', description: null, isSystem: true, permissions: [] },
      { code: 'ADMIN', name: 'Quản trị viên', description: null, isSystem: true, permissions: ['identity.roles.read'] },
    ];
  }
}

/**
 * Ghi lại email thay vì gửi; test lấy token / mã rõ từ đây.
 * `failWith`: đặt một lỗi để mô phỏng nhà cung cấp gửi thất bại (email không được ghi nhận).
 */
export class FakeEmailSender extends EmailSender {
  readonly sent: AuthEmail[] = [];
  failWith: Error | null = null;

  async send(email: AuthEmail): Promise<EmailSendResult> {
    if (this.failWith) throw this.failWith;
    this.sent.push(email);
    return { status: 'SENT', providerMessageId: `fake-${this.sent.length}` };
  }

  lastCodeFor(to: string, purpose?: OtpEmailPurpose): string {
    const email = [...this.sent]
      .reverse()
      .find((candidate) => candidate.type === 'OTP' && candidate.to === to && (!purpose || candidate.purpose === purpose));
    if (!email || email.type !== 'OTP') throw new Error(`No OTP email sent to ${to}`);
    return email.code;
  }

  typesSentTo(to: string): string[] {
    return this.sent.filter((email) => email.to === to).map((email) => (email.type === 'OTP' ? `OTP_${email.purpose}` : email.type));
  }

  lastTokenFor(type: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET', to: string): string {
    const email = [...this.sent].reverse().find((candidate) => candidate.type === type && candidate.to === to);
    if (!email || !('token' in email)) throw new Error(`No ${type} email sent`);
    return email.token;
  }
}

/** Lưu kết quả gửi email trong bộ nhớ, để test hạn mức ngày / tháng. */
export class InMemoryEmailDeliveriesRepository extends EmailDeliveriesRepository {
  readonly entries: (EmailDeliveryEntry & { id?: string })[] = [];

  /** Đồng bộ từ đầu tới cuối (không có await ở giữa) như khóa advisory của bản Prisma. */
  async reserve(type: string, at: Date, window: QuotaWindow): Promise<string | null> {
    const sent = (since: Date) => this.entries.filter((entry) => entry.status === 'SENT' && entry.at >= since).length;
    if (sent(window.dayStart) >= window.dailyLimit || sent(window.monthStart) >= window.monthlyLimit) return null;
    const id = randomUUID();
    this.entries.push({ id, type, status: 'SENT', providerMessageId: null, at });
    return id;
  }

  async settle(id: string, outcome: DeliverySettlement): Promise<void> {
    const index = this.entries.findIndex((entry) => entry.id === id);
    if (index < 0) return;
    if (outcome.status === 'SKIPPED') this.entries.splice(index, 1);
    else if (outcome.status === 'SENT') this.entries[index]!.providerMessageId = outcome.providerMessageId;
    else this.entries[index]!.status = 'FAILED';
  }

  async countSentSince(since: Date): Promise<number> {
    return this.entries.filter((entry) => entry.status === 'SENT' && entry.at >= since).length;
  }

  async record(entry: EmailDeliveryEntry): Promise<void> {
    this.entries.push({ ...entry });
  }
}

export class RecordingAuditLog extends SecurityAuditLog {
  readonly events: SecurityEvent[] = [];

  async record(event: SecurityEvent): Promise<void> {
    this.events.push(event);
  }

  types(): string[] {
    return this.events.map((event) => event.type);
  }
}

/** Bộ fake đầy đủ cho một test. */
export function createIdentityFakes() {
  const store = new InMemoryIdentityStore();
  return {
    store,
    clock: new FakeClock(),
    users: new InMemoryUsersRepository(store),
    sessions: new InMemorySessionsRepository(store),
    verificationTokens: new InMemoryEmailVerificationTokenRepository(store),
    resetTokens: new InMemoryPasswordResetTokenRepository(store),
    otpChallenges: new InMemoryOtpChallengesRepository(store),
    sms: new FakeSmsSender(),
    roles: new InMemoryRolesRepository(),
    email: new FakeEmailSender(),
    emailDeliveries: new InMemoryEmailDeliveriesRepository(),
    audit: new RecordingAuditLog(),
  };
}

export type IdentityFakes = ReturnType<typeof createIdentityFakes>;
