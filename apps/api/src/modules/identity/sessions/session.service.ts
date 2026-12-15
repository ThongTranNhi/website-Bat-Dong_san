import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG } from '../../../config/app-config.token.js';
import type { AppConfig } from '../../../config/env.js';
import { highestRole } from '../roles/role-codes.js';
import { AccessTokenService } from '../shared/access-token.service.js';
import { AuthError } from '../shared/auth-error.js';
import { addDays, addHours, Clock } from '../shared/clock.js';
import { generateOpaqueToken, hashOpaqueToken } from '../shared/opaque-token.js';
import { SecurityAuditLog } from '../shared/security-audit.js';
import type { UserAccount } from '../users/user.types.js';
import { UsersRepository } from '../users/users.repository.js';
import type { ClientContext, SessionRecord, SessionView } from './session.types.js';
import { SessionsRepository } from './sessions.repository.js';

export interface IssuedTokens {
  accessToken: string;
  /** Chỉ dùng để đặt HttpOnly cookie; không bao giờ trả trong JSON. */
  refreshToken: string;
  expiresIn: number;
  sessionId: string;
  /** `false` khi người dùng không chọn "Ghi nhớ đăng nhập": cookie không có Max-Age (hết khi đóng trình duyệt). */
  persistent: boolean;
}

export interface IssueOptions {
  /** "Ghi nhớ đăng nhập". Mặc định `true` (giữ hành vi của luồng đăng nhập bằng email). */
  remember?: boolean;
}

/**
 * Vòng đời session: cấp token, rotate refresh token, phát hiện reuse, logout, liệt kê và thu hồi.
 * Mỗi refresh token ứng với một dòng session; refresh tạo dòng mới cùng token family.
 */
@Injectable()
export class SessionService {
  constructor(
    @Inject(SessionsRepository) private readonly sessions: SessionsRepository,
    @Inject(UsersRepository) private readonly users: UsersRepository,
    @Inject(AccessTokenService) private readonly accessTokens: AccessTokenService,
    @Inject(SecurityAuditLog) private readonly audit: SecurityAuditLog,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** Tạo session mới (token family mới) sau khi đăng nhập thành công. */
  async issue(user: UserAccount, client: ClientContext, options: IssueOptions = {}): Promise<IssuedTokens> {
    const now = this.clock.now();
    const remember = options.remember ?? true;
    const refreshToken = generateOpaqueToken();
    const session = await this.sessions.create({
      userId: user.id,
      refreshTokenHash: hashOpaqueToken(refreshToken),
      tokenFamily: randomUUID(),
      expiresAt: remember ? this.refreshExpiry(now) : addHours(now, this.config.auth.shortSessionHours),
      now,
      ...client,
    });
    return this.buildTokens(user, session, refreshToken);
  }

  async refresh(refreshToken: string, client: ClientContext): Promise<IssuedTokens> {
    const now = this.clock.now();
    const session = await this.sessions.findByRefreshTokenHash(hashOpaqueToken(refreshToken));
    if (!session) throw new AuthError('AUTH_TOKEN_INVALID');

    if (session.revokedAt) {
      if (session.revokedReason === 'ROTATED') await this.handleReuse(session, client, now);
      throw new AuthError('AUTH_SESSION_REVOKED');
    }
    if (session.expiresAt <= now) throw new AuthError('AUTH_TOKEN_EXPIRED');

    const user = await this.users.findById(session.userId);
    if (!user || user.status !== 'ACTIVE') {
      await this.sessions.revokeFamily(session.tokenFamily, 'ACCOUNT_INACTIVE', now);
      throw new AuthError('AUTH_ACCOUNT_DISABLED');
    }

    const nextRefreshToken = generateOpaqueToken();
    const rotated = await this.sessions.rotate(session.id, {
      refreshTokenHash: hashOpaqueToken(nextRefreshToken),
      // Giữ nguyên độ dài phiên ban đầu (phiên ngắn vẫn ngắn sau khi rotate).
      expiresAt: new Date(now.getTime() + this.lifetimeMs(session)),
      now,
      ...client,
    });
    // Một request khác đã dùng cùng token trước (race): coi như reuse.
    if (!rotated) {
      await this.handleReuse(session, client, now);
      throw new AuthError('AUTH_SESSION_REVOKED');
    }
    return this.buildTokens(user, rotated, nextRefreshToken);
  }

  /** An toàn khi không có cookie hoặc token không hợp lệ: không làm gì và không báo lỗi. */
  async logout(refreshToken: string | undefined, client: ClientContext): Promise<void> {
    if (!refreshToken) return;
    const session = await this.sessions.findByRefreshTokenHash(hashOpaqueToken(refreshToken));
    if (!session || session.revokedAt) return;

    await this.sessions.revokeFamily(session.tokenFamily, 'LOGOUT', this.clock.now());
    await this.audit.record({ type: 'LOGOUT', userId: session.userId, sessionId: session.id, ...client });
  }

  async logoutAll(userId: string, client: ClientContext): Promise<void> {
    await this.sessions.revokeAllForUser(userId, 'LOGOUT_ALL', this.clock.now());
    await this.audit.record({ type: 'LOGOUT_ALL', userId, ...client });
  }

  async list(userId: string, currentSessionId: string): Promise<SessionView[]> {
    const sessions = await this.sessions.listActiveForUser(userId, this.clock.now());
    return sessions
      .sort((a, b) => b.lastUsedAt.getTime() - a.lastUsedAt.getTime())
      .map((session) => ({
        id: session.id,
        userAgent: session.userAgent,
        lastUsedAt: session.lastUsedAt.toISOString(),
        expiresAt: session.expiresAt.toISOString(),
        isCurrent: session.id === currentSessionId,
      }));
  }

  /** Thu hồi một session của chính user. Session của người khác được báo "không tìm thấy". */
  async revoke(userId: string, sessionId: string, client: ClientContext): Promise<void> {
    const session = await this.sessions.findById(sessionId);
    if (!session || session.userId !== userId || session.revokedAt) {
      throw new AuthError('AUTH_SESSION_NOT_FOUND');
    }
    await this.sessions.revokeFamily(session.tokenFamily, 'REVOKED_BY_USER', this.clock.now());
    await this.audit.record({ type: 'SESSION_REVOKED', userId, sessionId, ...client });
  }

  private async handleReuse(session: SessionRecord, client: ClientContext, now: Date): Promise<void> {
    await this.sessions.revokeFamily(session.tokenFamily, 'REUSE_DETECTED', now);
    await this.audit.record({
      type: 'REFRESH_TOKEN_REUSED',
      userId: session.userId,
      sessionId: session.id,
      ...client,
    });
  }

  private refreshExpiry(now: Date): Date {
    return addDays(now, this.config.auth.refreshTokenTtlDays);
  }

  private lifetimeMs(session: SessionRecord): number {
    return session.expiresAt.getTime() - session.createdAt.getTime();
  }

  /** Phiên dài (ghi nhớ đăng nhập) khi độ dài vượt phiên ngắn. */
  private isPersistent(session: SessionRecord): boolean {
    return this.lifetimeMs(session) > this.config.auth.shortSessionHours * 3_600_000;
  }

  private async buildTokens(user: UserAccount, session: SessionRecord, refreshToken: string): Promise<IssuedTokens> {
    const accessToken = await this.accessTokens.sign({
      userId: user.id,
      sessionId: session.id,
      role: highestRole(user.roles),
    });
    return {
      accessToken,
      refreshToken,
      expiresIn: this.config.auth.jwt.ttlSeconds,
      sessionId: session.id,
      persistent: this.isPersistent(session),
    };
  }
}
