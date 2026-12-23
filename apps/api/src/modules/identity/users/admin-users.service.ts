import { Inject, Injectable } from '@nestjs/common';
import { ROLE_CODES, type RoleCode, highestRole } from '../roles/role-codes.js';
import { SessionsRepository } from '../sessions/sessions.repository.js';
import { AuthError } from '../shared/auth-error.js';
import { Clock } from '../shared/clock.js';
import { SecurityAuditLog } from '../shared/security-audit.js';
import type { UserAccount, UserStatus } from './user.types.js';
import { type AdminUserQuery, UsersRepository } from './users.repository.js';

/** Mã lý do khóa tài khoản (không nhận văn bản tự do để audit không chứa dữ liệu cá nhân). */
export const SUSPEND_REASON_CODES = ['SPAM', 'FRAUD', 'POLICY_VIOLATION', 'OWNER_REQUEST', 'OTHER'] as const;
export type SuspendReasonCode = (typeof SUSPEND_REASON_CODES)[number];

/** Thông tin tài khoản cho màn quản trị nội bộ. Không có password hash, token hay số lần đăng nhập sai. */
export interface AdminUserView {
  id: string;
  displayName: string;
  email: string | null;
  phone: string | null;
  status: UserStatus;
  roles: RoleCode[];
  emailVerified: boolean;
  phoneVerified: boolean;
  demo: { registered: boolean; emailStepDone: boolean; identityStepDone: boolean };
  loginLocked: boolean;
  deletionRequested: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface AdminUserPage {
  items: AdminUserView[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface AdminActor {
  id: string;
  roles: readonly RoleCode[];
}

@Injectable()
export class AdminUsersService {
  constructor(
    @Inject(UsersRepository) private readonly users: UsersRepository,
    @Inject(SessionsRepository) private readonly sessions: SessionsRepository,
    @Inject(SecurityAuditLog) private readonly audit: SecurityAuditLog,
    @Inject(Clock) private readonly clock: Clock,
  ) {}

  async list(query: AdminUserQuery): Promise<AdminUserPage> {
    const { items, total } = await this.users.listForAdmin(query);
    const now = this.clock.now();
    return {
      items: items.map((user) => toAdminUserView(user, now)),
      page: query.page,
      pageSize: query.pageSize,
      totalItems: total,
      totalPages: Math.ceil(total / query.pageSize),
    };
  }

  async get(userId: string): Promise<AdminUserView> {
    const user = await this.users.findById(userId);
    if (!user) throw new AuthError('ADMIN_USER_NOT_FOUND');
    return toAdminUserView(user, this.clock.now());
  }

  /** Khóa tài khoản đang hoạt động: chặn đăng nhập và thu hồi mọi phiên ngay. */
  async suspend(actor: AdminActor, userId: string, reason: SuspendReasonCode): Promise<AdminUserView> {
    const target = await this.authorizedTarget(actor, userId);
    if (!(await this.users.setStatus(target.id, 'ACTIVE', 'SUSPENDED'))) throw new AuthError('ADMIN_USER_STATUS_CONFLICT');
    await this.sessions.revokeAllForUser(target.id, 'ACCOUNT_INACTIVE', this.clock.now());
    await this.audit.record({ type: 'ACCOUNT_SUSPENDED', userId: target.id, actorId: actor.id, reason });
    return this.get(target.id);
  }

  async reactivate(actor: AdminActor, userId: string): Promise<AdminUserView> {
    const target = await this.authorizedTarget(actor, userId);
    if (!(await this.users.setStatus(target.id, 'SUSPENDED', 'ACTIVE'))) throw new AuthError('ADMIN_USER_STATUS_CONFLICT');
    await this.audit.record({ type: 'ACCOUNT_REACTIVATED', userId: target.id, actorId: actor.id });
    return this.get(target.id);
  }

  /** Chỉ được khóa / mở tài khoản có role thấp hơn mình (không tự khóa, ADMIN không khóa ADMIN khác). */
  private async authorizedTarget(actor: AdminActor, userId: string): Promise<UserAccount> {
    const target = await this.users.findById(userId);
    if (!target) throw new AuthError('ADMIN_USER_NOT_FOUND');
    const rank = (roles: readonly RoleCode[]) => ROLE_CODES.indexOf(highestRole(roles));
    if (target.id === actor.id || rank(target.roles) >= rank(actor.roles)) throw new AuthError('AUTH_FORBIDDEN');
    return target;
  }
}

function toAdminUserView(user: UserAccount, now: Date): AdminUserView {
  return {
    id: user.id,
    displayName: user.displayName,
    email: user.email,
    phone: user.phone,
    status: user.status,
    roles: user.roles,
    emailVerified: user.emailVerifiedAt !== null,
    phoneVerified: user.phoneVerifiedAt !== null,
    demo: {
      registered: user.demoRegisteredAt !== null,
      emailStepDone: user.demoEmailVerifiedAt !== null,
      identityStepDone: user.demoIdentityVerifiedAt !== null,
    },
    loginLocked: user.lockedUntil !== null && user.lockedUntil > now,
    deletionRequested: user.deletionRequestedAt !== null,
    createdAt: user.createdAt.toISOString(),
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
  };
}
