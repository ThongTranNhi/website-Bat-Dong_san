import { Inject, Injectable } from '@nestjs/common';
import { type AuthContext, Clock, UserDirectory } from '../../identity/index.js';
import { AppSettings, AuditTrail, Notifier } from '../../platform/index.js';
import type { LeadStatus } from '../leads/lead.schemas.js';
import { LeadsRepository } from '../leads/leads.repository.js';
import { CrmError } from './crm-error.js';
import { autoAdvance, canTransition, isClosed } from './lead-state.js';
import { CrmPipelineRepository } from './pipeline.repository.js';
import type {
  ActivityView,
  AppointmentChanges,
  AppointmentFilter,
  AppointmentStatus,
  AppointmentView,
  CrmStats,
  DealFilter,
  DealStatus,
  DealTransactionType,
  DealView,
  LeadDetail,
  LeadFilter,
  LeadState,
  LeadSummary,
} from './pipeline.types.js';

export const CRM_PERMISSIONS = {
  readAll: 'crm.leads.read',
  work: 'crm.leads.work',
  manage: 'crm.leads.manage',
  reports: 'crm.reports.read',
} as const;

const DEAL_TRANSITIONS: Record<DealStatus, readonly DealStatus[]> = {
  DEPOSITED: ['CONTRACT_SIGNED', 'COMPLETED', 'CANCELLED'],
  CONTRACT_SIGNED: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

/** Đường dẫn trong Admin Dashboard tới một Lead (dùng cho thông báo). */
export const leadLink = (leadId: string) => `/admin/lead/${leadId}`;

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

const toPage = <T>(items: T[], total: number, page: number, pageSize: number): Page<T> => ({
  items,
  page,
  pageSize,
  totalItems: total,
  totalPages: Math.max(1, Math.ceil(total / pageSize)),
});

/**
 * CRM pipeline. Quy tắc phạm vi: nhân viên có crm.leads.read hoặc crm.leads.manage thấy mọi Lead; nhân viên chỉ có
 * crm.leads.work (Sales) chỉ thấy và thao tác Lead được giao cho mình — Lead của người khác trả 404 như không tồn tại.
 */
@Injectable()
export class CrmPipelineService {
  constructor(
    @Inject(CrmPipelineRepository) private readonly pipeline: CrmPipelineRepository,
    @Inject(LeadsRepository) private readonly leads: LeadsRepository,
    @Inject(UserDirectory) private readonly directory: UserDirectory,
    @Inject(Notifier) private readonly notifier: Notifier,
    @Inject(AuditTrail) private readonly audit: AuditTrail,
    @Inject(AppSettings) private readonly settings: AppSettings,
    @Inject(Clock) private readonly clock: Clock,
  ) {}

  // ---------------------------------------------------------------- Lead

  async listLeads(auth: AuthContext, filter: LeadFilter): Promise<Page<LeadSummary>> {
    const scoped = this.seesAll(auth) ? filter : { ...filter, assigneeId: auth.user.id };
    const { items, total } = await this.pipeline.listLeads(scoped);
    return toPage(items, total, filter.page, filter.pageSize);
  }

  async board(auth: AuthContext, assigneeId: string | undefined) {
    return { columns: await this.pipeline.board(this.seesAll(auth) ? assigneeId : auth.user.id, 30) };
  }

  async getLead(auth: AuthContext, leadId: string): Promise<LeadDetail> {
    await this.accessibleLead(auth, leadId);
    const lead = await this.pipeline.getLead(leadId);
    if (!lead) throw new CrmError('LEAD_NOT_FOUND');
    return lead;
  }

  /** Lead nhập tay (khách gọi hotline, đến văn phòng). Khách đã đồng ý được liên hệ qua kênh đó. */
  async createManualLead(
    auth: AuthContext,
    input: {
      fullName: string;
      phone: string;
      email: string | null;
      listingId: string | null;
      interest: string | null;
      preferredSchedule: string | null;
      message: string | null;
      assigneeId: string | null;
    },
  ): Promise<LeadDetail> {
    if (input.listingId && !(await this.pipeline.listingExists(input.listingId))) throw new CrmError('LISTING_NOT_FOUND');
    if (input.assigneeId) await this.requireStaff(input.assigneeId);
    const contact = await this.leads.findOrCreateContact({ fullName: input.fullName, phone: input.phone, email: input.email });
    const { id } = await this.pipeline.createManualLead({
      contactId: contact.id,
      listingId: input.listingId,
      interest: input.interest,
      preferredSchedule: input.preferredSchedule,
      message: input.message,
      assigneeId: input.assigneeId,
      actorId: auth.user.id,
      at: this.clock.now(),
    });
    await this.audit.record({ actorId: auth.user.id, action: 'LEAD_CREATED', targetType: 'LEAD', targetId: id, metadata: { source: 'MANUAL' } });
    if (input.assigneeId && input.assigneeId !== auth.user.id) await this.notifyAssigned(input.assigneeId, id, auth.user.id);
    return this.getLead(auth, id);
  }

  /** Phân công / đổi / thu hồi người phụ trách (quản lý). */
  async assign(auth: AuthContext, leadId: string, assigneeId: string | null): Promise<LeadDetail> {
    const lead = await this.accessibleLead(auth, leadId);
    if (isClosed(lead.status)) throw new CrmError('LEAD_CLOSED');
    if (assigneeId === lead.assigneeId) return this.getLead(auth, leadId);
    let staffName: string | null = null;
    if (assigneeId) staffName = (await this.requireStaff(assigneeId)).displayName;
    const next: LeadStatus = assigneeId
      ? lead.status === 'NEW' ? 'ASSIGNED' : lead.status
      : lead.status === 'ASSIGNED' ? 'NEW' : lead.status;
    const ok = await this.pipeline.assign(leadId, {
      assigneeId,
      expected: lead.status,
      next,
      actorId: auth.user.id,
      at: this.clock.now(),
      note: assigneeId ? `Phân công cho ${staffName}` : 'Thu hồi phân công',
    });
    if (!ok) throw new CrmError('LEAD_CONFLICT');
    await this.audit.record({
      actorId: auth.user.id,
      action: assigneeId ? 'LEAD_ASSIGNED' : 'LEAD_UNASSIGNED',
      targetType: 'LEAD',
      targetId: leadId,
      metadata: { assigneeId, previousAssigneeId: lead.assigneeId },
    });
    if (assigneeId && assigneeId !== auth.user.id) await this.notifyAssigned(assigneeId, leadId, auth.user.id);
    return this.getLead(auth, leadId);
  }

  async changeStatus(
    auth: AuthContext,
    leadId: string,
    to: LeadStatus,
    note: string | null,
    lostReason: string | null,
  ): Promise<LeadDetail> {
    const lead = await this.accessibleLead(auth, leadId);
    if (!canTransition(lead.status, to)) throw new CrmError('LEAD_TRANSITION_NOT_ALLOWED', [`${lead.status}->${to}`]);
    if (to === 'LOST' && !lostReason) throw new CrmError('LOST_REASON_REQUIRED');
    const ok = await this.pipeline.transition(leadId, {
      from: lead.status,
      to,
      actorId: auth.user.id,
      at: this.clock.now(),
      note,
      lostReason: to === 'LOST' ? lostReason : null,
    });
    if (!ok) throw new CrmError('LEAD_CONFLICT');
    await this.audit.record({
      actorId: auth.user.id,
      action: 'LEAD_STATUS_CHANGED',
      targetType: 'LEAD',
      targetId: leadId,
      metadata: { from: lead.status, to },
    });
    return this.getLead(auth, leadId);
  }

  /** Ghi chú tư vấn hoặc kết quả cuộc gọi. Cuộc gọi đầu tiên đưa Lead ASSIGNED sang CONTACTED. */
  async addActivity(auth: AuthContext, leadId: string, type: 'NOTE' | 'CALL', body: string): Promise<ActivityView> {
    const lead = await this.accessibleLead(auth, leadId);
    const now = this.clock.now();
    const activity = await this.pipeline.addActivity(leadId, { actorId: auth.user.id, type, body, at: now, markContacted: type === 'CALL' });
    if (type === 'CALL') await this.advance(lead, 'CONTACTED', auth.user.id, 'Đã liên hệ khách');
    return activity;
  }

  // ---------------------------------------------------------------- Lịch hẹn

  async listAppointments(auth: AuthContext, filter: AppointmentFilter): Promise<Page<AppointmentView>> {
    const scoped = this.seesAll(auth) ? filter : { ...filter, staffId: auth.user.id };
    const { items, total } = await this.pipeline.listAppointments(scoped);
    return toPage(items, total, filter.page, filter.pageSize);
  }

  async createAppointment(
    auth: AuthContext,
    leadId: string,
    input: { scheduledAt: Date; durationMinutes?: number; location: string; listingId?: string | null; staffId?: string; note: string | null },
  ): Promise<LeadDetail> {
    const lead = await this.accessibleLead(auth, leadId);
    if (isClosed(lead.status)) throw new CrmError('LEAD_CLOSED');
    const now = this.clock.now();
    if (input.scheduledAt.getTime() < now.getTime() - 5 * 60_000) throw new CrmError('APPOINTMENT_IN_PAST');
    const staffId = input.staffId ?? lead.assigneeId ?? auth.user.id;
    if (staffId !== auth.user.id && !this.manages(auth)) throw new CrmError('STAFF_SELF_ONLY');
    await this.requireStaff(staffId);
    const listingId = input.listingId === undefined ? lead.listingId : input.listingId;
    if (listingId && listingId !== lead.listingId && !(await this.pipeline.listingExists(listingId))) {
      throw new CrmError('LISTING_NOT_FOUND');
    }
    const durationMinutes = input.durationMinutes ?? (await this.settings.get('crm.default_appointment_minutes'));
    const { id } = await this.pipeline.createAppointment(
      { leadId, listingId, staffId, scheduledAt: input.scheduledAt, durationMinutes, location: input.location, note: input.note, createdById: auth.user.id },
      now,
    );
    await this.audit.record({ actorId: auth.user.id, action: 'APPOINTMENT_CREATED', targetType: 'APPOINTMENT', targetId: id, metadata: { leadId } });
    await this.advance(lead, 'APPOINTMENT', auth.user.id, 'Đã đặt lịch xem nhà');
    if (staffId !== auth.user.id) {
      await this.notifier.notify([staffId], {
        type: 'APPOINTMENT_ASSIGNED',
        title: 'Bạn có lịch hẹn xem nhà mới',
        body: `Lúc ${formatVietnamTime(input.scheduledAt)} tại ${input.location}`,
        link: leadLink(leadId),
        senderId: auth.user.id,
      });
    }
    return this.getLead(auth, leadId);
  }

  async updateAppointment(auth: AuthContext, appointmentId: string, changes: AppointmentChanges): Promise<AppointmentView> {
    const appointment = await this.pipeline.getAppointment(appointmentId);
    if (!appointment || !this.canTouch(auth, appointment.assigneeId, appointment.staffId)) throw new CrmError('APPOINTMENT_NOT_FOUND');
    if (appointment.status !== 'SCHEDULED') throw new CrmError('APPOINTMENT_NOT_EDITABLE');
    if (changes.status === 'COMPLETED' && !changes.outcome) throw new CrmError('OUTCOME_REQUIRED');
    if (changes.scheduledAt && changes.scheduledAt.getTime() < this.clock.now().getTime() - 5 * 60_000) {
      throw new CrmError('APPOINTMENT_IN_PAST');
    }
    if (changes.staffId && changes.staffId !== appointment.staffId) {
      if (!this.manages(auth)) throw new CrmError('STAFF_SELF_ONLY');
      await this.requireStaff(changes.staffId);
    }
    const ok = await this.pipeline.updateAppointment(appointmentId, 'SCHEDULED', changes, auth.user.id, this.clock.now());
    if (!ok) throw new CrmError('APPOINTMENT_NOT_EDITABLE');
    await this.audit.record({
      actorId: auth.user.id,
      action: 'APPOINTMENT_UPDATED',
      targetType: 'APPOINTMENT',
      targetId: appointmentId,
      metadata: { status: changes.status ?? 'SCHEDULED' },
    });
    const { items } = await this.pipeline.listAppointments({ leadId: appointment.leadId, page: 1, pageSize: 50 });
    const updated = items.find((item) => item.id === appointmentId);
    if (!updated) throw new CrmError('APPOINTMENT_NOT_FOUND');
    return updated;
  }

  // ---------------------------------------------------------------- Giao dịch

  async listDeals(auth: AuthContext, filter: DealFilter): Promise<Page<DealView>> {
    const scoped = this.seesAll(auth) ? filter : { ...filter, staffId: auth.user.id };
    const { items, total } = await this.pipeline.listDeals(scoped);
    return toPage(items, total, filter.page, filter.pageSize);
  }

  async createDeal(
    auth: AuthContext,
    leadId: string,
    input: {
      transactionType: DealTransactionType;
      agreedPrice: number;
      depositAmount: number | null;
      commissionAmount: number | null;
      listingId?: string | null;
      note: string | null;
    },
  ): Promise<LeadDetail> {
    const lead = await this.accessibleLead(auth, leadId);
    if (lead.status === 'LOST') throw new CrmError('LEAD_CLOSED');
    const listingId = input.listingId === undefined ? lead.listingId : input.listingId;
    if (listingId && listingId !== lead.listingId && !(await this.pipeline.listingExists(listingId))) {
      throw new CrmError('LISTING_NOT_FOUND');
    }
    const staffId = lead.assigneeId ?? auth.user.id;
    const now = this.clock.now();
    const { id } = await this.pipeline.createDeal(
      { leadId, listingId, transactionType: input.transactionType, agreedPrice: input.agreedPrice, depositAmount: input.depositAmount, commissionAmount: input.commissionAmount, staffId, note: input.note },
      auth.user.id,
      now,
    );
    await this.audit.record({ actorId: auth.user.id, action: 'DEAL_RECORDED', targetType: 'DEAL', targetId: id, metadata: { leadId } });
    await this.advance(lead, 'DEAL', auth.user.id, 'Khách đặt cọc / thương lượng giao dịch');
    return this.getLead(auth, leadId);
  }

  async updateDeal(auth: AuthContext, dealId: string, status: DealStatus, note: string | null): Promise<DealView> {
    const deal = await this.pipeline.getDeal(dealId);
    if (!deal || !this.canTouch(auth, deal.assigneeId, deal.staffId)) throw new CrmError('DEAL_NOT_FOUND');
    if (!DEAL_TRANSITIONS[deal.status].includes(status)) throw new CrmError('DEAL_TRANSITION_NOT_ALLOWED', [`${deal.status}->${status}`]);
    const now = this.clock.now();
    const final = status === 'COMPLETED' || status === 'CANCELLED';
    const ok = await this.pipeline.updateDeal(dealId, deal.status, { status, note, closedAt: final ? now : null }, auth.user.id, now);
    if (!ok) throw new CrmError('DEAL_TRANSITION_NOT_ALLOWED');
    await this.audit.record({ actorId: auth.user.id, action: 'DEAL_STATUS_CHANGED', targetType: 'DEAL', targetId: dealId, metadata: { from: deal.status, to: status } });
    if (status === 'COMPLETED') {
      const lead = await this.pipeline.getLeadState(deal.leadId);
      if (lead) await this.advance(lead, 'DEAL_COMPLETED', auth.user.id, 'Giao dịch hoàn tất');
    }
    const { items } = await this.pipeline.listDeals({ page: 1, pageSize: 50, staffId: deal.staffId });
    const updated = items.find((item) => item.id === dealId);
    if (!updated) throw new CrmError('DEAL_NOT_FOUND');
    return updated;
  }

  // ---------------------------------------------------------------- Thống kê, nhân viên

  async stats(days: number): Promise<CrmStats> {
    const now = this.clock.now();
    return this.pipeline.stats(new Date(now.getTime() - days * 86_400_000), now, await this.settings.get('crm.lead_sla_hours'));
  }

  async staff() {
    return { items: await this.directory.activeStaff() };
  }

  // ---------------------------------------------------------------- nội bộ

  private seesAll(auth: AuthContext): boolean {
    return auth.user.permissions.includes(CRM_PERMISSIONS.readAll) || this.manages(auth);
  }

  private manages(auth: AuthContext): boolean {
    return auth.user.permissions.includes(CRM_PERMISSIONS.manage);
  }

  private canTouch(auth: AuthContext, assigneeId: string | null, staffId: string): boolean {
    return this.seesAll(auth) || assigneeId === auth.user.id || staffId === auth.user.id;
  }

  private async accessibleLead(auth: AuthContext, leadId: string): Promise<LeadState> {
    const lead = await this.pipeline.getLeadState(leadId);
    if (!lead || (!this.seesAll(auth) && lead.assigneeId !== auth.user.id)) throw new CrmError('LEAD_NOT_FOUND');
    return lead;
  }

  private async requireStaff(userId: string) {
    const member = (await this.directory.activeStaff()).find((staff) => staff.id === userId);
    if (!member) throw new CrmError('ASSIGNEE_NOT_STAFF');
    return member;
  }

  /** Tự chuyển trạng thái theo sự kiện; bỏ qua nếu người khác vừa đổi (không báo lỗi cho thao tác chính). */
  private async advance(lead: LeadState, event: Parameters<typeof autoAdvance>[1], actorId: string, note: string): Promise<void> {
    const fresh = (await this.pipeline.getLeadState(lead.id)) ?? lead;
    const next = autoAdvance(fresh.status, event);
    if (!next) return;
    const ok = await this.pipeline.transition(lead.id, { from: fresh.status, to: next, actorId, at: this.clock.now(), note });
    if (ok) {
      await this.audit.record({ actorId, action: 'LEAD_STATUS_CHANGED', targetType: 'LEAD', targetId: lead.id, metadata: { from: fresh.status, to: next, auto: true } });
    }
  }

  private async notifyAssigned(assigneeId: string, leadId: string, actorId: string): Promise<void> {
    await this.notifier.notify([assigneeId], {
      type: 'LEAD_ASSIGNED',
      title: 'Bạn được giao một khách hàng mới',
      body: 'Vui lòng liên hệ khách trong thời hạn quy định.',
      link: leadLink(leadId),
      senderId: actorId,
    });
  }
}

/** "14:30 24/12/2026" theo giờ Việt Nam. */
export function formatVietnamTime(at: Date): string {
  const local = new Date(at.getTime() + 7 * 3600_000);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())} ${pad(local.getUTCDate())}/${pad(local.getUTCMonth() + 1)}/${local.getUTCFullYear()}`;
}

export type { AppointmentStatus };
