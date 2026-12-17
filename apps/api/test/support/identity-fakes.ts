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
import { type AuthEmail, EmailSender } from '../../src/modules/identity/shared/email-sender.js';
import { SecurityAuditLog, type SecurityEvent } from '../../src/modules/identity/shared/security-audit.js';
import type { UserAccount, UserStatus } from '../../src/modules/identity/users/user.types.js';
import {
  type NewPendingMember,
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
}

/** Giá trị mặc định cho các trường mới của UserAccount. */
const ACCOUNT_DEFAULTS = {
  email: null,
  normalizedEmail: null,
  phone: null,
  normalizedPhone: null,
  phoneVerifiedAt: null,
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
    if (changes.email) {
      const owner = await this.findByNormalizedEmail(changes.email.normalizedEmail);
      if (owner && owner.id !== userId) return 'EMAIL_TAKEN';
    }
    if (changes.displayName !== undefined) user.displayName = changes.displayName;
    if (changes.email !== undefined && (changes.email?.normalizedEmail ?? null) !== user.normalizedEmail) {
      Object.assign(user, {
        email: changes.email?.email ?? null,
        normalizedEmail: changes.email?.normalizedEmail ?? null,
        emailVerifiedAt: null,
      });
    }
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

  async create(input: NewOtpChallenge): Promise<void> {
    for (const challenge of this.store.otpChallenges.values()) {
      if (challenge.phone === input.phone && challenge.purpose === input.purpose && !challenge.consumedAt && !challenge.invalidatedAt) {
        challenge.invalidatedAt = input.now;
      }
    }
    const id = randomUUID();
    this.store.otpChallenges.set(id, {
      id,
      purpose: input.purpose,
      phone: input.phone,
      userId: input.userId,
      codeHash: input.codeHash,
      expiresAt: input.expiresAt,
      attempts: 0,
      createdAt: input.now,
      consumedAt: null,
      invalidatedAt: null,
    });
  }

  async createdSince(phone: string, since: Date): Promise<Date[]> {
    return [...this.store.otpChallenges.values()]
      .filter((challenge) => challenge.phone === phone && challenge.createdAt >= since)
      .map((challenge) => challenge.createdAt)
      .sort((a, b) => b.getTime() - a.getTime());
  }

  async findActive(phone: string, purpose: OtpPurpose, now: Date): Promise<OtpChallengeRecord | null> {
    const active = [...this.store.otpChallenges.values()]
      .filter(
        (challenge) =>
          challenge.phone === phone &&
          challenge.purpose === purpose &&
          !challenge.consumedAt &&
          !challenge.invalidatedAt &&
          challenge.expiresAt > now,
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
    if (!active) return null;
    const { consumedAt: _consumed, invalidatedAt: _invalidated, ...record } = active;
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

/** Ghi lại email thay vì gửi; test lấy token rõ từ đây. */
export class FakeEmailSender extends EmailSender {
  readonly sent: AuthEmail[] = [];

  async send(email: AuthEmail): Promise<void> {
    this.sent.push(email);
  }

  lastTokenFor(type: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET', to: string): string {
    const email = [...this.sent].reverse().find((candidate) => candidate.type === type && candidate.to === to);
    if (!email || !('token' in email)) throw new Error(`No ${type} email sent`);
    return email.token;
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
    audit: new RecordingAuditLog(),
  };
}

export type IdentityFakes = ReturnType<typeof createIdentityFakes>;
