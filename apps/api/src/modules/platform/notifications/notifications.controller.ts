import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import {
  type AuthContext,
  Clock,
  CurrentAuth,
  RequirePermissions,
  STAFF_ROLE_CODES,
  UserDirectory,
} from '../../identity/index.js';
import { AuditTrail } from '../audit-logs/audit-trail.js';
import { type Page, internalLinkSchema, pageFields, toPage } from '../shared/pagination.js';
import { PlatformError } from '../shared/platform-error.js';
import { type NotificationView, Notifier, type SentNotificationView } from './notifier.js';

const listSchema = z.strictObject(pageFields);
const readSchema = z.strictObject({ id: z.uuid().optional() });
const sendSchema = z.strictObject({
  audience: z.enum(['USERS', 'ALL_MEMBERS', 'ALL_STAFF']),
  userIds: z.array(z.uuid()).min(1).max(100).optional(),
  title: z.string().trim().min(3).max(200),
  body: z.string().trim().max(2000).optional(),
  link: internalLinkSchema.optional(),
});

/** Thông báo của chính người đăng nhập. */
@ApiTags('notifications')
@ApiBearerAuth()
@Controller('me/notifications')
export class MyNotificationsController {
  constructor(
    @Inject(Notifier) private readonly notifier: Notifier,
    @Inject(Clock) private readonly clock: Clock,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Thông báo của tôi, mới nhất trước (kèm số chưa đọc)' })
  async list(
    @CurrentAuth() auth: AuthContext,
    @Query({ schema: listSchema }) query: z.infer<typeof listSchema>,
  ): Promise<Page<NotificationView> & { unread: number }> {
    const { items, total, unread } = await this.notifier.listForUser(auth.user.id, query.page, query.pageSize);
    return { ...toPage(items, total, query.page, query.pageSize), unread };
  }

  @Post('read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đánh dấu đã đọc một thông báo (id) hoặc tất cả' })
  async read(
    @CurrentAuth() auth: AuthContext,
    @Body({ schema: readSchema }) body: z.infer<typeof readSchema>,
  ): Promise<{ updated: number }> {
    return { updated: await this.notifier.markRead(auth.user.id, body.id ?? null, this.clock.now()) };
  }
}

/** Gửi thông báo từ doanh nghiệp tới thành viên / nhân viên. */
@ApiTags('admin')
@ApiBearerAuth()
@RequirePermissions('platform.notifications.send')
@Controller('admin/notifications')
export class AdminNotificationsController {
  constructor(
    @Inject(Notifier) private readonly notifier: Notifier,
    @Inject(UserDirectory) private readonly directory: UserDirectory,
    @Inject(AuditTrail) private readonly audit: AuditTrail,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Thông báo đã gửi (ANNOUNCEMENT), mới nhất trước' })
  async sent(@Query({ schema: listSchema }) query: z.infer<typeof listSchema>): Promise<Page<SentNotificationView>> {
    const { items, total } = await this.notifier.listSent(query.page, query.pageSize);
    return toPage(items, total, query.page, query.pageSize);
  }

  @Post()
  @ApiOperation({ summary: 'Gửi thông báo cho danh sách tài khoản, mọi thành viên hoặc mọi nhân viên đang hoạt động' })
  async send(
    @CurrentAuth() auth: AuthContext,
    @Body({ schema: sendSchema }) body: z.infer<typeof sendSchema>,
  ): Promise<{ sent: number }> {
    let recipients: string[];
    if (body.audience === 'USERS') {
      const found = await this.directory.getSummaries(body.userIds ?? []);
      recipients = [...found.keys()];
    } else {
      recipients = await this.directory.activeUserIds(body.audience === 'ALL_MEMBERS' ? ['MEMBER'] : STAFF_ROLE_CODES);
    }
    if (recipients.length === 0) throw new PlatformError('NO_RECIPIENTS');
    const sent = await this.notifier.notify(recipients, {
      type: 'ANNOUNCEMENT',
      title: body.title,
      body: body.body ?? null,
      link: body.link ?? null,
      senderId: auth.user.id,
    });
    await this.audit.record({
      actorId: auth.user.id,
      action: 'NOTIFICATION_SENT',
      targetType: 'AUDIENCE',
      targetId: body.audience,
      metadata: { recipients: sent },
    });
    return { sent };
  }
}
