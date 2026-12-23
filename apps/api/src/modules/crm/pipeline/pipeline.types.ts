import type { LeadSource, LeadStatus } from '../leads/lead.schemas.js';

export const ACTIVITY_TYPES = ['NOTE', 'CALL', 'STATUS_CHANGE', 'ASSIGNMENT', 'APPOINTMENT', 'DEAL'] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];
export const APPOINTMENT_STATUSES = ['SCHEDULED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];
export const DEAL_STATUSES = ['DEPOSITED', 'CONTRACT_SIGNED', 'COMPLETED', 'CANCELLED'] as const;
export type DealStatus = (typeof DEAL_STATUSES)[number];
export type DealTransactionType = 'SALE' | 'RENT';

export interface Person {
  id: string;
  displayName: string | null;
}

export interface ListingRef {
  id: string;
  slug: string | null;
  code: string | null;
  title: string | null;
}

export interface LeadSummary {
  id: string;
  source: LeadSource;
  status: LeadStatus;
  contact: { id: string; fullName: string; phone: string; email: string | null };
  interest: string | null;
  preferredSchedule: string | null;
  listing: ListingRef | null;
  assignee: Person | null;
  createdAt: string;
  assignedAt: string | null;
  lastActivityAt: string | null;
}

export interface ActivityView {
  id: string;
  type: ActivityType;
  body: string | null;
  fromStatus: LeadStatus | null;
  toStatus: LeadStatus | null;
  actor: Person | null;
  createdAt: string;
}

export interface AppointmentView {
  id: string;
  leadId: string;
  contactName: string;
  listing: ListingRef | null;
  staff: Person;
  scheduledAt: string;
  durationMinutes: number;
  location: string;
  status: AppointmentStatus;
  note: string | null;
  outcome: string | null;
  createdAt: string;
}

export interface DealView {
  id: string;
  leadId: string;
  contactName: string;
  listing: ListingRef | null;
  transactionType: DealTransactionType;
  status: DealStatus;
  agreedPrice: number;
  depositAmount: number | null;
  commissionAmount: number | null;
  staff: Person;
  note: string | null;
  closedAt: string | null;
  createdAt: string;
}

export interface LeadDetail extends LeadSummary {
  message: string | null;
  pagePath: string | null;
  consentVersion: string;
  consentedAt: string;
  firstContactedAt: string | null;
  closedAt: string | null;
  lostReason: string | null;
  activities: ActivityView[];
  appointments: AppointmentView[];
  deals: DealView[];
}

/** Trạng thái tối thiểu để kiểm tra quyền và điều kiện trước khi ghi. */
export interface LeadState {
  id: string;
  status: LeadStatus;
  assigneeId: string | null;
  listingId: string | null;
  firstContactedAt: Date | null;
}

export interface LeadFilter {
  q?: string;
  status?: LeadStatus;
  source?: LeadSource;
  /** Id nhân viên, hoặc 'none' = chưa phân công. */
  assigneeId?: string;
  page: number;
  pageSize: number;
}

export interface AppointmentFilter {
  from?: Date;
  to?: Date;
  staffId?: string;
  status?: AppointmentStatus;
  leadId?: string;
  page: number;
  pageSize: number;
}

export interface DealFilter {
  status?: DealStatus;
  staffId?: string;
  page: number;
  pageSize: number;
}

export interface StaffPerformance {
  staff: Person;
  assigned: number;
  open: number;
  won: number;
  lost: number;
  /** Trung bình giờ từ lúc phân công tới lần liên hệ đầu; null nếu chưa có. */
  avgFirstResponseHours: number | null;
  appointmentsCompleted: number;
  dealsCompletedValue: number;
}

export interface CrmStats {
  since: string;
  totals: { leads: number; won: number; lost: number; open: number; unassigned: number; overdue: number };
  byStatus: Record<string, number>;
  bySource: Record<string, number>;
  conversionRate: number | null;
  upcomingAppointments: number;
  deals: { count: number; completed: number; completedValue: number; commission: number };
  staff: StaffPerformance[];
}

export interface NewManualLead {
  contactId: string;
  listingId: string | null;
  interest: string | null;
  preferredSchedule: string | null;
  message: string | null;
  assigneeId: string | null;
  actorId: string;
  at: Date;
}

export interface StatusChange {
  from: LeadStatus;
  to: LeadStatus;
  actorId: string | null;
  at: Date;
  note: string | null;
  lostReason?: string | null;
}

export interface NewAppointment {
  leadId: string;
  listingId: string | null;
  staffId: string;
  scheduledAt: Date;
  durationMinutes: number;
  location: string;
  note: string | null;
  createdById: string;
}

export interface AppointmentChanges {
  status?: AppointmentStatus;
  outcome?: string | null;
  scheduledAt?: Date;
  durationMinutes?: number;
  location?: string;
  note?: string | null;
  staffId?: string;
}

export interface NewDeal {
  leadId: string;
  listingId: string | null;
  transactionType: DealTransactionType;
  agreedPrice: number;
  depositAmount: number | null;
  commissionAmount: number | null;
  staffId: string;
  note: string | null;
}

export interface DealChanges {
  status?: DealStatus;
  agreedPrice?: number;
  depositAmount?: number | null;
  commissionAmount?: number | null;
  note?: string | null;
  closedAt?: Date | null;
}

export interface AppointmentRef {
  id: string;
  leadId: string;
  staffId: string;
  status: AppointmentStatus;
  assigneeId: string | null;
}

export interface DealRef {
  id: string;
  leadId: string;
  staffId: string;
  status: DealStatus;
  assigneeId: string | null;
}
