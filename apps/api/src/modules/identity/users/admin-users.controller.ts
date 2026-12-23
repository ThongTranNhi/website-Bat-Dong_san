import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentAuth, RequirePermissions } from '../auth/auth.decorators.js';
import type { AuthContext } from '../auth/authentication.service.js';
import { ROLE_CODES } from '../roles/role-codes.js';
import {
  ASSIGNABLE_ROLES,
  type AdminUserPage,
  type AdminUserView,
  AdminUsersService,
  STAFF_ROLES,
  SUSPEND_REASON_CODES,
} from './admin-users.service.js';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '../shared/password-hasher.js';
import { normalizePhone } from './normalize-phone.js';

export const READ_USERS_PERMISSION = 'identity.users.read';
export const MANAGE_USERS_PERMISSION = 'identity.users.manage';
export const ASSIGN_ROLES_PERMISSION = 'identity.roles.assign';

const listQuerySchema = z.strictObject({
  q: z.string().trim().max(100).optional(),
  status: z.enum(['PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'DISABLED']).optional(),
  role: z.enum(ROLE_CODES).optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

const createStaffSchema = z.strictObject({
  displayName: z.string().trim().min(2).max(100),
  email: z.string().trim().max(254).pipe(z.email()),
  phone: z
    .string()
    .trim()
    .max(20)
    .refine((value) => normalizePhone(value) !== null, 'invalid Vietnamese mobile number')
    .optional(),
  role: z.enum(STAFF_ROLES),
  initialPassword: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH),
});
const changeRoleSchema = z.strictObject({ role: z.enum(ASSIGNABLE_ROLES) });

const suspendBodySchema = z.strictObject({ reasonCode: z.enum(SUSPEND_REASON_CODES) });

/** Quản lý tài khoản cho Admin Dashboard. Dữ liệu liên hệ chỉ trả cho nhân viên có permission, không dùng ở trang công khai. */
@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin/users')
export class AdminUsersController {
  constructor(@Inject(AdminUsersService) private readonly adminUsers: AdminUsersService) {}

  @Get()
  @RequirePermissions(READ_USERS_PERMISSION)
  @ApiOperation({ summary: 'Danh sách tài khoản (tìm theo tên, email, số điện thoại; lọc trạng thái, role)' })
  list(@Query({ schema: listQuerySchema }) query: z.infer<typeof listQuerySchema>): Promise<AdminUserPage> {
    return this.adminUsers.list(query);
  }

  @Get(':userId')
  @RequirePermissions(READ_USERS_PERMISSION)
  @ApiOperation({ summary: 'Chi tiết một tài khoản' })
  get(@Param('userId', { schema: z.uuid() }) userId: string): Promise<AdminUserView> {
    return this.adminUsers.get(userId);
  }

  @Post('staff')
  @RequirePermissions(MANAGE_USERS_PERMISSION, ASSIGN_ROLES_PERMISSION)
  @ApiOperation({ summary: 'Tạo tài khoản nhân viên (EMPLOYEE / TEAM_LEAD) với mật khẩu khởi tạo; ghi audit (không ghi mật khẩu)' })
  createStaff(@CurrentAuth() auth: AuthContext, @Body({ schema: createStaffSchema }) body: z.infer<typeof createStaffSchema>): Promise<AdminUserView> {
    return this.adminUsers.createStaff(auth.user, body);
  }

  @Post(':userId/role')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(MANAGE_USERS_PERMISSION, ASSIGN_ROLES_PERMISSION)
  @ApiOperation({ summary: 'Đổi role nghiệp vụ (MEMBER / EMPLOYEE / TEAM_LEAD) cho tài khoản cấp thấp hơn; thu hồi phiên' })
  changeRole(
    @CurrentAuth() auth: AuthContext,
    @Param('userId', { schema: z.uuid() }) userId: string,
    @Body({ schema: changeRoleSchema }) body: z.infer<typeof changeRoleSchema>,
  ): Promise<AdminUserView> {
    return this.adminUsers.changeRole(auth.user, userId, body.role);
  }

  @Post(':userId/suspend')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(MANAGE_USERS_PERMISSION)
  @ApiOperation({ summary: 'Khóa tài khoản đang hoạt động (thu hồi mọi phiên, ghi audit)' })
  suspend(
    @CurrentAuth() auth: AuthContext,
    @Param('userId', { schema: z.uuid() }) userId: string,
    @Body({ schema: suspendBodySchema }) body: z.infer<typeof suspendBodySchema>,
  ): Promise<AdminUserView> {
    return this.adminUsers.suspend(auth.user, userId, body.reasonCode);
  }

  @Post(':userId/reactivate')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(MANAGE_USERS_PERMISSION)
  @ApiOperation({ summary: 'Mở khóa tài khoản đã bị khóa (ghi audit)' })
  reactivate(
    @CurrentAuth() auth: AuthContext,
    @Param('userId', { schema: z.uuid() }) userId: string,
  ): Promise<AdminUserView> {
    return this.adminUsers.reactivate(auth.user, userId);
  }
}
