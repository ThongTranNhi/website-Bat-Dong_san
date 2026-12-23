import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { type AuthContext, CurrentAuth, RequirePermissions } from '../../identity/index.js';
import { CRM_PERMISSIONS, CrmPipelineService } from './pipeline.service.js';
import {
  activitySchema,
  appointmentCreateSchema,
  appointmentListQuerySchema,
  appointmentUpdateSchema,
  assignSchema,
  boardQuerySchema,
  dealCreateSchema,
  dealListQuerySchema,
  dealUpdateSchema,
  leadListQuerySchema,
  manualLeadSchema,
  statsQuerySchema,
  statusSchema,
} from './pipeline.schemas.js';

const id = z.uuid();

/**
 * CRM cho nhân viên. Mọi route cần crm.leads.work; Sales chỉ thấy Lead / lịch hẹn / giao dịch của mình
 * (kiểm tra ở service). Phân công và tạo Lead thủ công cần crm.leads.manage; thống kê cần crm.reports.read.
 */
@ApiTags('crm')
@ApiBearerAuth()
@RequirePermissions(CRM_PERMISSIONS.work)
@Controller('crm')
export class CrmPipelineController {
  constructor(@Inject(CrmPipelineService) private readonly crm: CrmPipelineService) {}

  @Get('leads')
  @ApiOperation({ summary: 'Danh sách Lead (Sales: chỉ Lead được giao), tìm theo tên / SĐT / email / nhu cầu' })
  listLeads(@CurrentAuth() auth: AuthContext, @Query({ schema: leadListQuerySchema }) query: z.infer<typeof leadListQuerySchema>) {
    return this.crm.listLeads(auth, query);
  }

  @Get('board')
  @ApiOperation({ summary: 'Kanban: Lead theo trạng thái (tối đa 30 mỗi cột) và tổng số' })
  board(@CurrentAuth() auth: AuthContext, @Query({ schema: boardQuerySchema }) query: z.infer<typeof boardQuerySchema>) {
    return this.crm.board(auth, query.assigneeId);
  }

  @Get('staff')
  @ApiOperation({ summary: 'Nhân viên đang hoạt động (để phân công, chọn người dẫn khách)' })
  staff() {
    return this.crm.staff();
  }

  @Get('stats')
  @RequirePermissions(CRM_PERMISSIONS.work, CRM_PERMISSIONS.reports)
  @ApiOperation({ summary: 'Hiệu quả xử lý Lead: theo trạng thái, nguồn, nhân viên; tỷ lệ chuyển đổi; Lead quá hạn' })
  stats(@Query({ schema: statsQuerySchema }) query: z.infer<typeof statsQuerySchema>) {
    return this.crm.stats(query.days);
  }

  @Get('leads/:leadId')
  @ApiOperation({ summary: 'Chi tiết Lead: liên hệ, lịch sử chăm sóc, lịch hẹn, giao dịch' })
  getLead(@CurrentAuth() auth: AuthContext, @Param('leadId', { schema: id }) leadId: string) {
    return this.crm.getLead(auth, leadId);
  }

  @Post('leads')
  @RequirePermissions(CRM_PERMISSIONS.work, CRM_PERMISSIONS.manage)
  @ApiOperation({ summary: 'Tạo Lead thủ công (khách gọi hotline / đến văn phòng)' })
  createLead(@CurrentAuth() auth: AuthContext, @Body({ schema: manualLeadSchema }) body: z.infer<typeof manualLeadSchema>) {
    return this.crm.createManualLead(auth, {
      fullName: body.fullName,
      phone: body.phone,
      email: body.email ?? null,
      listingId: body.listingId ?? null,
      interest: body.interest ?? null,
      preferredSchedule: body.preferredSchedule ?? null,
      message: body.message ?? null,
      assigneeId: body.assigneeId ?? null,
    });
  }

  @Post('leads/:leadId/assign')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(CRM_PERMISSIONS.work, CRM_PERMISSIONS.manage)
  @ApiOperation({ summary: 'Phân công / đổi / thu hồi nhân viên phụ trách (gửi thông báo cho người được giao)' })
  assign(
    @CurrentAuth() auth: AuthContext,
    @Param('leadId', { schema: id }) leadId: string,
    @Body({ schema: assignSchema }) body: z.infer<typeof assignSchema>,
  ) {
    return this.crm.assign(auth, leadId, body.assigneeId);
  }

  @Post('leads/:leadId/status')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Chuyển trạng thái Lead theo pipeline (LOST cần lý do)' })
  status(
    @CurrentAuth() auth: AuthContext,
    @Param('leadId', { schema: id }) leadId: string,
    @Body({ schema: statusSchema }) body: z.infer<typeof statusSchema>,
  ) {
    return this.crm.changeStatus(auth, leadId, body.status, body.note ?? null, body.lostReason ?? null);
  }

  @Post('leads/:leadId/activities')
  @ApiOperation({ summary: 'Ghi chú tư vấn hoặc kết quả cuộc gọi (cuộc gọi đầu tiên chuyển Lead sang Đã liên hệ)' })
  activity(
    @CurrentAuth() auth: AuthContext,
    @Param('leadId', { schema: id }) leadId: string,
    @Body({ schema: activitySchema }) body: z.infer<typeof activitySchema>,
  ) {
    return this.crm.addActivity(auth, leadId, body.type, body.body);
  }

  @Post('leads/:leadId/appointments')
  @ApiOperation({ summary: 'Đặt lịch hẹn xem nhà (điểm hẹn do doanh nghiệp chọn)' })
  createAppointment(
    @CurrentAuth() auth: AuthContext,
    @Param('leadId', { schema: id }) leadId: string,
    @Body({ schema: appointmentCreateSchema }) body: z.infer<typeof appointmentCreateSchema>,
  ) {
    return this.crm.createAppointment(auth, leadId, { ...body, note: body.note ?? null });
  }

  @Post('leads/:leadId/deals')
  @ApiOperation({ summary: 'Ghi nhận giao dịch (đặt cọc) cho Lead' })
  createDeal(
    @CurrentAuth() auth: AuthContext,
    @Param('leadId', { schema: id }) leadId: string,
    @Body({ schema: dealCreateSchema }) body: z.infer<typeof dealCreateSchema>,
  ) {
    return this.crm.createDeal(auth, leadId, {
      transactionType: body.transactionType,
      agreedPrice: body.agreedPrice,
      depositAmount: body.depositAmount ?? null,
      commissionAmount: body.commissionAmount ?? null,
      listingId: body.listingId,
      note: body.note ?? null,
    });
  }

  @Get('appointments')
  @ApiOperation({ summary: 'Lịch hẹn (lọc khoảng thời gian, nhân viên, trạng thái); Sales chỉ thấy lịch của mình' })
  appointments(@CurrentAuth() auth: AuthContext, @Query({ schema: appointmentListQuerySchema }) query: z.infer<typeof appointmentListQuerySchema>) {
    return this.crm.listAppointments(auth, query);
  }

  @Patch('appointments/:appointmentId')
  @ApiOperation({ summary: 'Cập nhật lịch hẹn: đổi giờ / điểm hẹn, hoàn thành (kèm kết quả), hủy, khách không đến' })
  updateAppointment(
    @CurrentAuth() auth: AuthContext,
    @Param('appointmentId', { schema: id }) appointmentId: string,
    @Body({ schema: appointmentUpdateSchema }) body: z.infer<typeof appointmentUpdateSchema>,
  ) {
    return this.crm.updateAppointment(auth, appointmentId, body);
  }

  @Get('deals')
  @ApiOperation({ summary: 'Giao dịch (lọc trạng thái, nhân viên); Sales chỉ thấy giao dịch của mình' })
  deals(@CurrentAuth() auth: AuthContext, @Query({ schema: dealListQuerySchema }) query: z.infer<typeof dealListQuerySchema>) {
    return this.crm.listDeals(auth, query);
  }

  @Patch('deals/:dealId')
  @ApiOperation({ summary: 'Đổi trạng thái giao dịch (hoàn tất → Lead thành công)' })
  updateDeal(
    @CurrentAuth() auth: AuthContext,
    @Param('dealId', { schema: id }) dealId: string,
    @Body({ schema: dealUpdateSchema }) body: z.infer<typeof dealUpdateSchema>,
  ) {
    return this.crm.updateDeal(auth, dealId, body.status, body.note ?? null);
  }
}
