import type {
  ActivityType,
  ActivityView,
  AppointmentChanges,
  AppointmentFilter,
  AppointmentRef,
  AppointmentView,
  CrmStats,
  DealChanges,
  DealFilter,
  DealRef,
  DealView,
  LeadDetail,
  LeadFilter,
  LeadState,
  LeadSummary,
  NewAppointment,
  NewDeal,
  NewManualLead,
  StatusChange,
} from './pipeline.types.js';
import type { LeadStatus } from '../leads/lead.schemas.js';

/**
 * Lưu trữ CRM pipeline. Mọi thao tác ghi đổi trạng thái đều có điều kiện (trạng thái mong đợi) để hai nhân viên
 * thao tác cùng lúc không ghi đè nhau; trả false khi điều kiện không còn đúng.
 * Mỗi thao tác ghi kèm một dòng lead_activities trong cùng transaction.
 */
export abstract class CrmPipelineRepository {
  abstract listLeads(filter: LeadFilter): Promise<{ items: LeadSummary[]; total: number }>;
  /** Kanban: mỗi trạng thái tối đa `perColumn` Lead (hoạt động gần nhất trước) + tổng số. */
  abstract board(assigneeId: string | undefined, perColumn: number): Promise<{ status: LeadStatus; total: number; items: LeadSummary[] }[]>;
  abstract getLead(id: string): Promise<LeadDetail | null>;
  abstract getLeadState(id: string): Promise<LeadState | null>;

  abstract createManualLead(input: NewManualLead): Promise<{ id: string }>;
  /** Đổi người phụ trách khi trạng thái vẫn là `expected`; đặt trạng thái `next`. */
  abstract assign(
    leadId: string,
    change: { assigneeId: string | null; expected: LeadStatus; next: LeadStatus; actorId: string; at: Date; note: string },
  ): Promise<boolean>;
  abstract transition(leadId: string, change: StatusChange): Promise<boolean>;
  /** Thêm ghi chú / cuộc gọi; `markContacted` ghi first_contacted_at nếu chưa có. */
  abstract addActivity(
    leadId: string,
    input: { actorId: string; type: Extract<ActivityType, 'NOTE' | 'CALL'>; body: string; at: Date; markContacted: boolean },
  ): Promise<ActivityView>;

  abstract createAppointment(input: NewAppointment, at: Date): Promise<{ id: string }>;
  abstract getAppointment(id: string): Promise<AppointmentRef | null>;
  abstract updateAppointment(id: string, expected: AppointmentRef['status'], changes: AppointmentChanges, actorId: string, at: Date): Promise<boolean>;
  abstract listAppointments(filter: AppointmentFilter): Promise<{ items: AppointmentView[]; total: number }>;

  abstract createDeal(input: NewDeal, actorId: string, at: Date): Promise<{ id: string }>;
  abstract getDeal(id: string): Promise<DealRef | null>;
  abstract updateDeal(id: string, expected: DealRef['status'], changes: DealChanges, actorId: string, at: Date): Promise<boolean>;
  abstract listDeals(filter: DealFilter): Promise<{ items: DealView[]; total: number }>;

  abstract stats(since: Date, now: Date, slaHours: number): Promise<CrmStats>;
  /** Tin đang công khai có id này (gắn Lead / lịch hẹn / giao dịch). */
  abstract listingExists(listingId: string): Promise<boolean>;
}
