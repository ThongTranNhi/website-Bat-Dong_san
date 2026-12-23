import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentAuth, RequirePermissions } from '../auth/auth.decorators.js';
import type { AuthContext } from '../auth/authentication.service.js';
import { ROLE_CODES } from '../roles/role-codes.js';
import { type AdminUserPage, type AdminUserView, AdminUsersService, SUSPEND_REASON_CODES } from './admin-users.service.js';

export const READ_USERS_PERMISSION = 'identity.users.read';
export const MANAGE_USERS_PERMISSION = 'identity.users.manage';

const listQuerySchema = z.strictObject({
  q: z.string().trim().max(100).optional(),
  status: z.enum(['PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'DISABLED']).optional(),
  role: z.enum(ROLE_CODES).optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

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
