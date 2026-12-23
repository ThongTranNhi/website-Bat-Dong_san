import { Inject, Injectable } from '@nestjs/common';
import { AuditTrail } from '../../platform/index.js';
import { ROLE_CODES, type RoleCode, highestRole } from '../roles/role-codes.js';
import { SessionsRepository } from '../sessions/sessions.repository.js';
import { AuthError } from '../shared/auth-error.js';
import { Clock } from '../shared/clock.js';
import { PasswordHasher } from '../shared/password-hasher.js';
import { SecurityAuditLog } from '../shared/security-audit.js';
import { normalizeEmail } from './normalize-email.js';
import { normalizePhone } from './normalize-phone.js';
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

/** Role nghiệp vụ quản trị có thể gán qua Admin Dashboard. ADMIN / SUPER_ADMIN chỉ gán bằng quy trình riêng (database). */
export const ASSIGNABLE_ROLES = ['MEMBER', 'EMPLOYEE', 'TEAM_LEAD'] as const satisfies readonly RoleCode[];
export const STAFF_ROLES = ['EMPLOYEE', 'TEAM_LEAD'] as const satisfies readonly RoleCode[];
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

export interface NewStaffInput {
  displayName: string;
  email: string;
  phone?: string;
  role: (typeof STAFF_ROLES)[number];
  /** Mật khẩu khởi tạo do quản trị đặt và trao trực tiếp; nhân viên đổi sau lần đăng nhập đầu. Không ghi log. */
  initialPassword: string;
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
    @Inject(AuditTrail) private readonly trail: AuditTrail,
    @Inject(PasswordHasher) private readonly hasher: PasswordHasher,
  ) {}

  /** Tạo tài khoản nhân viên (Sales / trưởng nhóm). Người tạo phải có cấp cao hơn role được gán. */
  async createStaff(actor: AdminActor, input: NewStaffInput): Promise<AdminUserView> {
    if (rank([input.role]) >= rank(actor.roles)) throw new AuthError('AUTH_FORBIDDEN');
    const phone = input.phone ? normalizePhone(input.phone) : null;
    const created = await this.users.createStaffAccount({
      email: input.email,
      normalizedEmail: normalizeEmail(input.email),
      phone: phone ? input.phone!.trim() : null,
      normalizedPhone: phone,
      passwordHash: await this.hasher.hash(input.initialPassword),
      displayName: input.displayName,
      role: input.role,
      createdById: actor.id,
      at: this.clock.now(),
    });
    if (!created) throw new AuthError('AUTH_ACCOUNT_EXISTS');
    await this.trail.record({ actorId: actor.id, action: 'STAFF_CREATED', targetType: 'USER', targetId: created.id, metadata: { role: input.role } });
    return toAdminUserView(created, this.clock.now());
  }

  /**
   * Đổi role nghiệp vụ (MEMBER / EMPLOYEE / TEAM_LEAD). Chỉ với tài khoản có cấp thấp hơn mình và role mới cũng thấp hơn
   * mình; thu hồi mọi phiên để quyền mới áp dụng ngay.
   */
  async changeRole(actor: AdminActor, userId: string, role: AssignableRole): Promise<AdminUserView> {
    const target = await this.authorizedTarget(actor, userId);
    if (rank([role]) >= rank(actor.roles)) throw new AuthError('AUTH_FORBIDDEN');
    if (target.roles.length === 1 && target.roles[0] === role) return this.get(target.id);
    if (target.status !== 'ACTIVE') throw new AuthError('ADMIN_USER_STATUS_CONFLICT');
    if (!(await this.users.replaceRoles(target.id, target.roles, role, actor.id))) throw new AuthError('ADMIN_USER_STATUS_CONFLICT');
    await this.sessions.revokeAllForUser(target.id, 'ACCOUNT_INACTIVE', this.clock.now());
    await this.trail.record({
      actorId: actor.id,
      action: 'ROLE_CHANGED',
      targetType: 'USER',
      targetId: target.id,
      metadata: { from: target.roles.join(','), to: role },
    });
    return this.get(target.id);
  }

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
    await this.trail.record({ actorId: actor.id, action: 'ACCOUNT_SUSPENDED', targetType: 'USER', targetId: target.id, metadata: { reason } });
    return this.get(target.id);
  }

  async reactivate(actor: AdminActor, userId: string): Promise<AdminUserView> {
    const target = await this.authorizedTarget(actor, userId);
    if (!(await this.users.setStatus(target.id, 'SUSPENDED', 'ACTIVE'))) throw new AuthError('ADMIN_USER_STATUS_CONFLICT');
    await this.audit.record({ type: 'ACCOUNT_REACTIVATED', userId: target.id, actorId: actor.id });
    await this.trail.record({ actorId: actor.id, action: 'ACCOUNT_REACTIVATED', targetType: 'USER', targetId: target.id });
    return this.get(target.id);
  }

  /** Chỉ được khóa / mở tài khoản có role thấp hơn mình (không tự khóa, ADMIN không khóa ADMIN khác). */
  private async authorizedTarget(actor: AdminActor, userId: string): Promise<UserAccount> {
    const target = await this.users.findById(userId);
    if (!target) throw new AuthError('ADMIN_USER_NOT_FOUND');
    if (target.id === actor.id || rank(target.roles) >= rank(actor.roles)) throw new AuthError('AUTH_FORBIDDEN');
    return target;
  }
}

const rank = (roles: readonly RoleCode[]) => ROLE_CODES.indexOf(highestRole(roles));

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
