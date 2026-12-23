import { Body, Controller, Delete, Get, Inject, Param, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { type AuthContext, CurrentAuth, Public, RequirePermissions } from '../../identity/index.js';
import { AuditTrail } from '../audit-logs/audit-trail.js';
import { type SettingView, SettingsService } from './settings.service.js';

const keyParam = z.string().regex(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/).max(80);
const updateSchema = z.strictObject({ value: z.unknown() });

@ApiTags('settings')
@Controller('settings')
export class PublicSettingsController {
  constructor(@Inject(SettingsService) private readonly settings: SettingsService) {}

  @Public()
  @Get('public')
  @ApiOperation({ summary: 'Thông tin doanh nghiệp công khai cho website (hotline, email, địa chỉ, giờ làm việc)' })
  get(): Promise<Record<string, unknown>> {
    return this.settings.publicValues();
  }
}

@ApiTags('admin')
@ApiBearerAuth()
@RequirePermissions('platform.settings.manage')
@Controller('admin/settings')
export class AdminSettingsController {
  constructor(
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(AuditTrail) private readonly audit: AuditTrail,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Danh sách cài đặt (giá trị hiện hành, mặc định, người sửa gần nhất)' })
  async list(): Promise<{ items: SettingView[] }> {
    return { items: await this.settings.list() };
  }

  @Put(':key')
  @ApiOperation({ summary: 'Đổi một cài đặt (kiểm tra kiểu theo danh sách cố định, ghi audit)' })
  async update(
    @CurrentAuth() auth: AuthContext,
    @Param('key', { schema: keyParam }) key: string,
    @Body({ schema: updateSchema }) body: z.infer<typeof updateSchema>,
  ): Promise<{ items: SettingView[] }> {
    const { previous } = await this.settings.update(key, body.value, auth.user.id);
    // Chỉ ghi kiểu dữ liệu cũ / mới, không ghi nội dung (có thể là thông tin liên hệ).
    await this.audit.record({
      actorId: auth.user.id,
      action: 'SETTING_UPDATED',
      targetType: 'SETTING',
      targetId: key,
      metadata: { hadValue: previous !== null },
    });
    return { items: await this.settings.list() };
  }

  @Delete(':key')
  @ApiOperation({ summary: 'Đưa một cài đặt về giá trị mặc định' })
  async reset(
    @CurrentAuth() auth: AuthContext,
    @Param('key', { schema: keyParam }) key: string,
  ): Promise<{ items: SettingView[] }> {
    await this.settings.reset(key);
    await this.audit.record({ actorId: auth.user.id, action: 'SETTING_RESET', targetType: 'SETTING', targetId: key });
    return { items: await this.settings.list() };
  }
}
