import { randomUUID } from 'node:crypto';
import {
  type ContactRecord,
  type DuplicateLeadProbe,
  type LeadListFilter,
  type LeadListItem,
  LeadsRepository,
  type NewLead,
} from '../../src/modules/crm/leads/leads.repository.js';
import { LEAD_STATUSES, type LeadStatus } from '../../src/modules/crm/leads/lead.schemas.js';
import { CrmPipelineRepository } from '../../src/modules/crm/pipeline/pipeline.repository.js';
import type {
  ActivityType,
  ActivityView,
  AppointmentChanges,
  AppointmentFilter,
  AppointmentRef,
  AppointmentStatus,
  AppointmentView,
  CrmStats,
  DealChanges,
  DealFilter,
  DealRef,
  DealStatus,
  DealView,
  LeadDetail,
  LeadFilter,
  LeadState,
  LeadSummary,
  ListingRef,
  NewAppointment,
  NewDeal,
  NewManualLead,
  Person,
  StatusChange,
} from '../../src/modules/crm/pipeline/pipeline.types.js';
import type { Clock } from '../../src/modules/identity/index.js';

export interface StoredLead extends NewLead {
  id: string;
  status: LeadStatus;
  createdAt: Date;
  assigneeId?: string | null;
  assignedAt?: Date | null;
  firstContactedAt?: Date | null;
  closedAt?: Date | null;
  lostReason?: string | null;
  lastActivityAt?: Date | null;
}

/** LeadsRepository in-memory, cùng hành vi với bản Prisma (chống trùng Contact, chỉ bổ sung email còn thiếu). */
export class InMemoryLeadsRepository extends LeadsRepository {
  readonly contacts: ContactRecord[] = [];
  readonly leads: StoredLead[] = [];
  /** slug → id của các tin đang công khai. */
  readonly publishedListings = new Map<string, string>();

  constructor(private readonly clock: Clock) {
    super();
  }

  async findPublishedListingId(slug: string): Promise<string | null> {
    return this.publishedListings.get(slug) ?? null;
  }

  async findOrCreateContact(input: { fullName: string; phone: string; email: string | null }): Promise<ContactRecord> {
    const existing = this.contacts.find((contact) => contact.phone === input.phone);
    if (existing) {
      if (!existing.email && input.email) existing.email = input.email;
      return { ...existing };
    }
    const contact = { id: randomUUID(), ...input };
    this.contacts.push(contact);
    return { ...contact };
  }

  async hasRecentDuplicate(probe: DuplicateLeadProbe): Promise<boolean> {
    return this.leads.some(
      (lead) =>
        lead.contactId === probe.contactId &&
        lead.source === probe.source &&
        lead.listingId === probe.listingId &&
        lead.interest === probe.interest &&
        lead.createdAt >= probe.createdAfter,
    );
  }

  async createLead(lead: NewLead): Promise<{ id: string }> {
    const stored: StoredLead = { ...lead, id: randomUUID(), status: 'NEW', createdAt: this.clock.now() };
    this.leads.push(stored);
    return { id: stored.id };
  }

  async list(filter: LeadListFilter): Promise<{ items: LeadListItem[]; totalItems: number }> {
    const slugById = new Map([...this.publishedListings].map(([slug, id]) => [id, slug]));
    const matching = this.leads
      .filter((lead) => (!filter.status || lead.status === filter.status) && (!filter.source || lead.source === filter.source))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const start = (filter.page - 1) * filter.pageSize;
    const items = matching.slice(start, start + filter.pageSize).map((lead) => {
      const contact = this.contacts.find((candidate) => candidate.id === lead.contactId);
      if (!contact) throw new Error('contact missing');
      return {
        id: lead.id,
        source: lead.source,
        status: lead.status,
        listingSlug: lead.listingId ? (slugById.get(lead.listingId) ?? null) : null,
        interest: lead.interest,
        preferredSchedule: lead.preferredSchedule,
        message: lead.message,
        pagePath: lead.pagePath,
        consentVersion: lead.consentVersion,
        consentedAt: lead.consentedAt,
        createdAt: lead.createdAt,
        contact: { ...contact },
      };
    });
    return { items, totalItems: matching.length };
  }
}

// -----------------------------------------------------------------------------
// CRM pipeline in-memory: cùng quy tắc ghi có điều kiện như bản Prisma.
// -----------------------------------------------------------------------------

interface StoredActivity {
  id: string;
  leadId: string;
  actorId: string | null;
  type: ActivityType;
  body: string | null;
  fromStatus: LeadStatus | null;
  toStatus: LeadStatus | null;
  createdAt: Date;
}

interface StoredAppointment extends NewAppointment {
  id: string;
  status: AppointmentStatus;
  outcome: string | null;
  createdAt: Date;
}

interface StoredDeal extends NewDeal {
  id: string;
  status: DealStatus;
  closedAt: Date | null;
  createdAt: Date;
}

export class InMemoryCrmPipelineRepository extends CrmPipelineRepository {
  readonly activities: StoredActivity[] = [];
  readonly appointments: StoredAppointment[] = [];
  readonly deals: StoredDeal[] = [];
  /** Tin có trong hệ thống (id → tiêu đề). */
  readonly listings = new Map<string, string>();

  constructor(
    private readonly leads: InMemoryLeadsRepository,
    private readonly displayName: (userId: string) => string | null,
  ) {
    super();
  }

  private person(id: string | null | undefined): Person | null {
    return id ? { id, displayName: this.displayName(id) } : null;
  }

  private listing(id: string | null | undefined): ListingRef | null {
    return id ? { id, slug: null, code: null, title: this.listings.get(id) ?? null } : null;
  }

  private lead(id: string): StoredLead {
    const lead = this.leads.leads.find((candidate) => candidate.id === id);
    if (!lead) throw new Error(`lead ${id} missing`);
    return lead;
  }

  private summary(lead: StoredLead): LeadSummary {
    const contact = this.leads.contacts.find((candidate) => candidate.id === lead.contactId);
    if (!contact) throw new Error('contact missing');
    return {
      id: lead.id,
      source: lead.source,
      status: lead.status,
      contact: { ...contact },
      interest: lead.interest,
      preferredSchedule: lead.preferredSchedule,
      listing: this.listing(lead.listingId),
      assignee: this.person(lead.assigneeId),
      createdAt: lead.createdAt.toISOString(),
      assignedAt: lead.assignedAt?.toISOString() ?? null,
      lastActivityAt: lead.lastActivityAt?.toISOString() ?? null,
    };
  }

  private activity(leadId: string, input: Omit<StoredActivity, 'id' | 'leadId'>): StoredActivity {
    const stored = { id: randomUUID(), leadId, ...input };
    this.activities.push(stored);
    return stored;
  }

  private filtered(filter: Pick<LeadFilter, 'q' | 'status' | 'source' | 'assigneeId'>): StoredLead[] {
    const q = filter.q?.toLowerCase();
    return this.leads.leads
      .filter((lead) => !filter.status || lead.status === filter.status)
      .filter((lead) => !filter.source || lead.source === filter.source)
      .filter((lead) =>
        filter.assigneeId === 'none' ? !lead.assigneeId : !filter.assigneeId || lead.assigneeId === filter.assigneeId,
      )
      .filter((lead) => {
        if (!q) return true;
        const contact = this.leads.contacts.find((candidate) => candidate.id === lead.contactId);
        return [contact?.fullName.toLowerCase(), contact?.phone, contact?.email ?? '', lead.interest?.toLowerCase() ?? ''].some(
          (value) => value?.includes(q),
        );
      })
      .sort((a, b) => (b.lastActivityAt ?? b.createdAt).getTime() - (a.lastActivityAt ?? a.createdAt).getTime());
  }

  async listLeads(filter: LeadFilter) {
    const all = this.filtered(filter);
    const start = (filter.page - 1) * filter.pageSize;
    return { items: all.slice(start, start + filter.pageSize).map((lead) => this.summary(lead)), total: all.length };
  }

  async board(assigneeId: string | undefined, perColumn: number) {
    const all = this.filtered({ assigneeId });
    return LEAD_STATUSES.map((status) => {
      const column = all.filter((lead) => lead.status === status);
      return { status, total: column.length, items: column.slice(0, perColumn).map((lead) => this.summary(lead)) };
    });
  }

  private appointmentView(row: StoredAppointment): AppointmentView {
    const lead = this.lead(row.leadId);
    return {
      id: row.id,
      leadId: row.leadId,
      contactName: this.leads.contacts.find((contact) => contact.id === lead.contactId)?.fullName ?? '',
      listing: this.listing(row.listingId),
      staff: this.person(row.staffId) as Person,
      scheduledAt: row.scheduledAt.toISOString(),
      durationMinutes: row.durationMinutes,
      location: row.location,
      status: row.status,
      note: row.note,
      outcome: row.outcome,
      createdAt: row.createdAt.toISOString(),
    };
  }

  private dealView(row: StoredDeal): DealView {
    const lead = this.lead(row.leadId);
    return {
      id: row.id,
      leadId: row.leadId,
      contactName: this.leads.contacts.find((contact) => contact.id === lead.contactId)?.fullName ?? '',
      listing: this.listing(row.listingId),
      transactionType: row.transactionType,
      status: row.status,
      agreedPrice: row.agreedPrice,
      depositAmount: row.depositAmount,
      commissionAmount: row.commissionAmount,
      staff: this.person(row.staffId) as Person,
      note: row.note,
      closedAt: row.closedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async getLead(id: string): Promise<LeadDetail | null> {
    const lead = this.leads.leads.find((candidate) => candidate.id === id);
    if (!lead) return null;
    return {
      ...this.summary(lead),
      message: lead.message,
      pagePath: lead.pagePath,
      consentVersion: lead.consentVersion,
      consentedAt: lead.consentedAt.toISOString(),
      firstContactedAt: lead.firstContactedAt?.toISOString() ?? null,
      closedAt: lead.closedAt?.toISOString() ?? null,
      lostReason: lead.lostReason ?? null,
      activities: this.activities
        .filter((activity) => activity.leadId === id)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map((activity) => ({
          id: activity.id,
          type: activity.type,
          body: activity.body,
          fromStatus: activity.fromStatus,
          toStatus: activity.toStatus,
          actor: this.person(activity.actorId),
          createdAt: activity.createdAt.toISOString(),
        })),
      appointments: this.appointments.filter((row) => row.leadId === id).map((row) => this.appointmentView(row)),
      deals: this.deals.filter((row) => row.leadId === id).map((row) => this.dealView(row)),
    };
  }

  async getLeadState(id: string): Promise<LeadState | null> {
    const lead = this.leads.leads.find((candidate) => candidate.id === id);
    return lead
      ? { id: lead.id, status: lead.status, assigneeId: lead.assigneeId ?? null, listingId: lead.listingId, firstContactedAt: lead.firstContactedAt ?? null }
      : null;
  }

  async createManualLead(input: NewManualLead) {
    const { id } = await this.leads.createLead({
      contactId: input.contactId,
      source: 'MANUAL',
      listingId: input.listingId,
      interest: input.interest,
      preferredSchedule: input.preferredSchedule,
      message: input.message,
      pagePath: null,
      consentVersion: 'STAFF-ENTRY',
      consentedAt: input.at,
    });
    const lead = this.lead(id);
    Object.assign(lead, {
      status: input.assigneeId ? 'ASSIGNED' : 'NEW',
      assigneeId: input.assigneeId,
      assignedAt: input.assigneeId ? input.at : null,
      lastActivityAt: input.at,
    });
    this.activity(id, { actorId: input.actorId, type: 'NOTE', body: 'Nhân viên tạo Lead thủ công', fromStatus: null, toStatus: null, createdAt: input.at });
    return { id };
  }

  async assign(
    leadId: string,
    change: { assigneeId: string | null; expected: LeadStatus; next: LeadStatus; actorId: string; at: Date; note: string },
  ) {
    const lead = this.lead(leadId);
    if (lead.status !== change.expected) return false;
    Object.assign(lead, { assigneeId: change.assigneeId, assignedAt: change.assigneeId ? change.at : null, status: change.next, lastActivityAt: change.at });
    this.activity(leadId, { actorId: change.actorId, type: 'ASSIGNMENT', body: change.note, fromStatus: change.expected, toStatus: change.next, createdAt: change.at });
    return true;
  }

  async transition(leadId: string, change: StatusChange) {
    const lead = this.lead(leadId);
    if (lead.status !== change.from) return false;
    const closing = change.to === 'WON' || change.to === 'LOST';
    Object.assign(lead, {
      status: change.to,
      lastActivityAt: change.at,
      closedAt: closing ? change.at : null,
      lostReason: change.to === 'LOST' ? (change.lostReason ?? null) : null,
    });
    if (change.to === 'CONTACTED' && !lead.firstContactedAt) lead.firstContactedAt = change.at;
    this.activity(leadId, { actorId: change.actorId, type: 'STATUS_CHANGE', body: change.note, fromStatus: change.from, toStatus: change.to, createdAt: change.at });
    return true;
  }

  async addActivity(
    leadId: string,
    input: { actorId: string; type: 'NOTE' | 'CALL'; body: string; at: Date; markContacted: boolean },
  ): Promise<ActivityView> {
    const lead = this.lead(leadId);
    lead.lastActivityAt = input.at;
    if (input.markContacted && !lead.firstContactedAt) lead.firstContactedAt = input.at;
    const row = this.activity(leadId, { actorId: input.actorId, type: input.type, body: input.body, fromStatus: null, toStatus: null, createdAt: input.at });
    return { id: row.id, type: row.type, body: row.body, fromStatus: null, toStatus: null, actor: this.person(row.actorId), createdAt: row.createdAt.toISOString() };
  }

  async createAppointment(input: NewAppointment, at: Date) {
    const row: StoredAppointment = { ...input, id: randomUUID(), status: 'SCHEDULED', outcome: null, createdAt: at };
    this.appointments.push(row);
    this.lead(input.leadId).lastActivityAt = at;
    this.activity(input.leadId, { actorId: input.createdById, type: 'APPOINTMENT', body: `Đặt lịch tại ${input.location}`, fromStatus: null, toStatus: null, createdAt: at });
    return { id: row.id };
  }

  async getAppointment(id: string): Promise<AppointmentRef | null> {
    const row = this.appointments.find((candidate) => candidate.id === id);
    return row ? { id: row.id, leadId: row.leadId, staffId: row.staffId, status: row.status, assigneeId: this.lead(row.leadId).assigneeId ?? null } : null;
  }

  async updateAppointment(id: string, expected: AppointmentStatus, changes: AppointmentChanges, actorId: string, at: Date) {
    const row = this.appointments.find((candidate) => candidate.id === id);
    if (!row || row.status !== expected) return false;
    const defined = Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined));
    Object.assign(row, defined);
    this.activity(row.leadId, { actorId, type: 'APPOINTMENT', body: `Cập nhật lịch hẹn: ${row.status}`, fromStatus: null, toStatus: null, createdAt: at });
    return true;
  }

  async listAppointments(filter: AppointmentFilter) {
    const rows = this.appointments
      .filter((row) => !filter.staffId || row.staffId === filter.staffId)
      .filter((row) => !filter.status || row.status === filter.status)
      .filter((row) => !filter.leadId || row.leadId === filter.leadId)
      .filter((row) => !filter.from || row.scheduledAt >= filter.from)
      .filter((row) => !filter.to || row.scheduledAt < filter.to)
      .sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime());
    const start = (filter.page - 1) * filter.pageSize;
    return { items: rows.slice(start, start + filter.pageSize).map((row) => this.appointmentView(row)), total: rows.length };
  }

  async createDeal(input: NewDeal, actorId: string, at: Date) {
    const row: StoredDeal = { ...input, id: randomUUID(), status: 'DEPOSITED', closedAt: null, createdAt: at };
    this.deals.push(row);
    this.activity(input.leadId, { actorId, type: 'DEAL', body: 'Ghi nhận giao dịch', fromStatus: null, toStatus: null, createdAt: at });
    return { id: row.id };
  }

  async getDeal(id: string): Promise<DealRef | null> {
    const row = this.deals.find((candidate) => candidate.id === id);
    return row ? { id: row.id, leadId: row.leadId, staffId: row.staffId, status: row.status, assigneeId: this.lead(row.leadId).assigneeId ?? null } : null;
  }

  async updateDeal(id: string, expected: DealStatus, changes: DealChanges, actorId: string, at: Date) {
    const row = this.deals.find((candidate) => candidate.id === id);
    if (!row || row.status !== expected) return false;
    if (changes.status) row.status = changes.status;
    if (changes.note !== undefined) row.note = changes.note;
    if (changes.closedAt !== undefined) row.closedAt = changes.closedAt;
    this.activity(row.leadId, { actorId, type: 'DEAL', body: `Giao dịch: ${row.status}`, fromStatus: null, toStatus: null, createdAt: at });
    return true;
  }

  async listDeals(filter: DealFilter) {
    const rows = this.deals
      .filter((row) => !filter.status || row.status === filter.status)
      .filter((row) => !filter.staffId || row.staffId === filter.staffId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const start = (filter.page - 1) * filter.pageSize;
    return { items: rows.slice(start, start + filter.pageSize).map((row) => this.dealView(row)), total: rows.length };
  }

  async stats(since: Date, now: Date, slaHours: number): Promise<CrmStats> {
    const leads = this.leads.leads.filter((lead) => lead.createdAt >= since);
    const count = (status: LeadStatus) => leads.filter((lead) => lead.status === status).length;
    const byStatus = Object.fromEntries(LEAD_STATUSES.map((status) => [status, count(status)]).filter(([, value]) => value));
    const bySource: Record<string, number> = {};
    for (const lead of leads) bySource[lead.source] = (bySource[lead.source] ?? 0) + 1;
    const won = count('WON');
    const lost = count('LOST');
    const completed = this.deals.filter((deal) => deal.status === 'COMPLETED' && deal.createdAt >= since);
    const staffIds = [...new Set(leads.map((lead) => lead.assigneeId).filter((id): id is string => Boolean(id)))];
    return {
      since: since.toISOString(),
      totals: {
        leads: leads.length,
        won,
        lost,
        open: leads.length - won - lost,
        unassigned: this.leads.leads.filter((lead) => !lead.assigneeId && lead.status !== 'WON' && lead.status !== 'LOST').length,
        overdue: this.leads.leads.filter(
          (lead) => !lead.firstContactedAt && (lead.status === 'NEW' || lead.status === 'ASSIGNED') && lead.createdAt.getTime() < now.getTime() - slaHours * 3_600_000,
        ).length,
      },
      byStatus,
      bySource,
      conversionRate: won + lost ? Math.round((won / (won + lost)) * 1000) / 10 : null,
      upcomingAppointments: this.appointments.filter((row) => row.status === 'SCHEDULED' && row.scheduledAt >= now).length,
      deals: {
        count: this.deals.filter((deal) => deal.createdAt >= since).length,
        completed: completed.length,
        completedValue: completed.reduce((sum, deal) => sum + deal.agreedPrice, 0),
        commission: completed.reduce((sum, deal) => sum + (deal.commissionAmount ?? 0), 0),
      },
      staff: staffIds.map((staffId) => {
        const mine = leads.filter((lead) => lead.assigneeId === staffId);
        return {
          staff: this.person(staffId) as Person,
          assigned: mine.length,
          open: mine.filter((lead) => lead.status !== 'WON' && lead.status !== 'LOST').length,
          won: mine.filter((lead) => lead.status === 'WON').length,
          lost: mine.filter((lead) => lead.status === 'LOST').length,
          avgFirstResponseHours: null,
          appointmentsCompleted: this.appointments.filter((row) => row.staffId === staffId && row.status === 'COMPLETED').length,
          dealsCompletedValue: completed.filter((deal) => deal.staffId === staffId).reduce((sum, deal) => sum + deal.agreedPrice, 0),
        };
      }),
    };
  }

  async listingExists(listingId: string): Promise<boolean> {
    return this.listings.has(listingId);
  }
}
