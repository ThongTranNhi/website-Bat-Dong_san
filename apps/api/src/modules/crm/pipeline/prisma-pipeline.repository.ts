import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import { LEAD_STATUSES, type LeadStatus } from '../leads/lead.schemas.js';
import { OPEN_STATUSES } from './lead-state.js';
import { CrmPipelineRepository } from './pipeline.repository.js';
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
  ListingRef,
  NewAppointment,
  NewDeal,
  NewManualLead,
  Person,
  StaffPerformance,
  StatusChange,
} from './pipeline.types.js';

const PERSON = { select: { id: true, profile: { select: { displayName: true } } } } as const;
const LISTING_REF = {
  select: {
    id: true,
    slug: true,
    code: true,
    revisions: { orderBy: { revisionNumber: 'desc' }, take: 1, select: { title: true } },
  },
} as const;

const SUMMARY_INCLUDE = {
  contact: { select: { id: true, fullName: true, phone: true, email: true } },
  listing: LISTING_REF,
  assignee: PERSON,
} satisfies Prisma.LeadInclude;

type PersonRow = { id: string; profile: { displayName: string } | null };
type ListingRow = { id: string; slug: string | null; code: string | null; revisions: { title: string | null }[] };

const person = (row: PersonRow | null): Person | null =>
  row ? { id: row.id, displayName: row.profile?.displayName ?? null } : null;
const listingRef = (row: ListingRow | null): ListingRef | null =>
  row ? { id: row.id, slug: row.slug, code: row.code, title: row.revisions[0]?.title ?? null } : null;
const iso = (value: Date | null) => value?.toISOString() ?? null;
const num = (value: bigint | null) => (value === null ? null : Number(value));

function toSummary(row: Prisma.LeadGetPayload<{ include: typeof SUMMARY_INCLUDE }>): LeadSummary {
  return {
    id: row.id,
    source: row.source,
    status: row.status,
    contact: row.contact,
    interest: row.interest,
    preferredSchedule: row.preferredSchedule,
    listing: listingRef(row.listing),
    assignee: person(row.assignee),
    createdAt: row.createdAt.toISOString(),
    assignedAt: iso(row.assignedAt),
    lastActivityAt: iso(row.lastActivityAt),
  };
}

const APPOINTMENT_INCLUDE = {
  lead: { select: { contact: { select: { fullName: true } } } },
  listing: LISTING_REF,
  staff: PERSON,
} satisfies Prisma.AppointmentInclude;

function toAppointment(row: Prisma.AppointmentGetPayload<{ include: typeof APPOINTMENT_INCLUDE }>): AppointmentView {
  return {
    id: row.id,
    leadId: row.leadId,
    contactName: row.lead.contact.fullName,
    listing: listingRef(row.listing),
    staff: person(row.staff) as Person,
    scheduledAt: row.scheduledAt.toISOString(),
    durationMinutes: row.durationMinutes,
    location: row.location,
    status: row.status,
    note: row.note,
    outcome: row.outcome,
    createdAt: row.createdAt.toISOString(),
  };
}

const DEAL_INCLUDE = APPOINTMENT_INCLUDE satisfies Prisma.DealInclude;

function toDeal(row: Prisma.DealGetPayload<{ include: typeof DEAL_INCLUDE }>): DealView {
  return {
    id: row.id,
    leadId: row.leadId,
    contactName: row.lead.contact.fullName,
    listing: listingRef(row.listing),
    transactionType: row.transactionType,
    status: row.status,
    agreedPrice: Number(row.agreedPrice),
    depositAmount: num(row.depositAmount),
    commissionAmount: num(row.commissionAmount),
    staff: person(row.staff) as Person,
    note: row.note,
    closedAt: iso(row.closedAt),
    createdAt: row.createdAt.toISOString(),
  };
}

function leadWhere(filter: Pick<LeadFilter, 'q' | 'status' | 'source' | 'assigneeId'>): Prisma.LeadWhereInput {
  const q = filter.q?.trim();
  const digits = q?.replace(/\D/g, '');
  return {
    ...(filter.status ? { status: filter.status } : {}),
    ...(filter.source ? { source: filter.source } : {}),
    ...(filter.assigneeId === 'none' ? { assigneeId: null } : filter.assigneeId ? { assigneeId: filter.assigneeId } : {}),
    ...(q
      ? {
          OR: [
            { contact: { fullName: { contains: q, mode: 'insensitive' } } },
            { contact: { email: { contains: q.toLowerCase(), mode: 'insensitive' } } },
            ...(digits && digits.length >= 3 ? [{ contact: { phone: { contains: digits.replace(/^0/, '') } } }] : []),
            { interest: { contains: q, mode: 'insensitive' } },
          ],
        }
      : {}),
  };
}

const LEAD_ORDER: Prisma.LeadOrderByWithRelationInput[] = [
  { lastActivityAt: { sort: 'desc', nulls: 'last' } },
  { createdAt: 'desc' },
  { id: 'asc' },
];

@Injectable()
export class PrismaCrmPipelineRepository extends CrmPipelineRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    super();
  }

  async listLeads(filter: LeadFilter): Promise<{ items: LeadSummary[]; total: number }> {
    const where = leadWhere(filter);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.lead.findMany({
        where,
        include: SUMMARY_INCLUDE,
        orderBy: LEAD_ORDER,
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
      }),
      this.prisma.lead.count({ where }),
    ]);
    return { items: rows.map(toSummary), total };
  }

  async board(assigneeId: string | undefined, perColumn: number) {
    const base = leadWhere({ assigneeId });
    const [counts, ...columns] = await this.prisma.$transaction([
      this.prisma.lead.groupBy({ by: ['status'], where: base, _count: { _all: true }, orderBy: { status: 'asc' } }),
      ...LEAD_STATUSES.map((status) =>
        this.prisma.lead.findMany({ where: { ...base, status }, include: SUMMARY_INCLUDE, orderBy: LEAD_ORDER, take: perColumn }),
      ),
    ]);
    const totals = new Map(counts.map((row) => [row.status, typeof row._count === 'object' ? (row._count._all ?? 0) : 0]));
    return LEAD_STATUSES.map((status, index) => ({
      status,
      total: totals.get(status) ?? 0,
      items: (columns[index] as Prisma.LeadGetPayload<{ include: typeof SUMMARY_INCLUDE }>[]).map(toSummary),
    }));
  }

  async getLead(id: string): Promise<LeadDetail | null> {
    const row = await this.prisma.lead.findUnique({
      where: { id },
      include: {
        ...SUMMARY_INCLUDE,
        activities: { include: { actor: PERSON }, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], take: 200 },
        appointments: { include: APPOINTMENT_INCLUDE, orderBy: { scheduledAt: 'desc' } },
        deals: { include: DEAL_INCLUDE, orderBy: { createdAt: 'desc' } },
      },
    });
    if (!row) return null;
    return {
      ...toSummary(row),
      message: row.message,
      pagePath: row.pagePath,
      consentVersion: row.consentVersion,
      consentedAt: row.consentedAt.toISOString(),
      firstContactedAt: iso(row.firstContactedAt),
      closedAt: iso(row.closedAt),
      lostReason: row.lostReason,
      activities: row.activities.map(
        (activity): ActivityView => ({
          id: activity.id,
          type: activity.type,
          body: activity.body,
          fromStatus: activity.fromStatus,
          toStatus: activity.toStatus,
          actor: person(activity.actor),
          createdAt: activity.createdAt.toISOString(),
        }),
      ),
      appointments: row.appointments.map(toAppointment),
      deals: row.deals.map(toDeal),
    };
  }

  async getLeadState(id: string): Promise<LeadState | null> {
    return this.prisma.lead.findUnique({
      where: { id },
      select: { id: true, status: true, assigneeId: true, listingId: true, firstContactedAt: true },
    });
  }

  async createManualLead(input: NewManualLead): Promise<{ id: string }> {
    return this.prisma.$transaction(async (tx) => {
      const lead = await tx.lead.create({
        data: {
          contactId: input.contactId,
          source: 'MANUAL',
          status: input.assigneeId ? 'ASSIGNED' : 'NEW',
          listingId: input.listingId,
          interest: input.interest,
          preferredSchedule: input.preferredSchedule,
          message: input.message,
          consentVersion: 'STAFF-ENTRY',
          consentedAt: input.at,
          assigneeId: input.assigneeId,
          assignedAt: input.assigneeId ? input.at : null,
          lastActivityAt: input.at,
        },
        select: { id: true },
      });
      await tx.leadActivity.create({
        data: { leadId: lead.id, actorId: input.actorId, type: 'NOTE', body: 'Nhân viên tạo Lead thủ công', createdAt: input.at },
      });
      if (input.assigneeId) {
        await tx.leadActivity.create({
          data: { leadId: lead.id, actorId: input.actorId, type: 'ASSIGNMENT', body: 'Phân công khi tạo Lead', fromStatus: 'NEW', toStatus: 'ASSIGNED', createdAt: input.at },
        });
      }
      return lead;
    });
  }

  async assign(
    leadId: string,
    change: { assigneeId: string | null; expected: LeadStatus; next: LeadStatus; actorId: string; at: Date; note: string },
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.lead.updateMany({
        where: { id: leadId, status: change.expected },
        data: {
          assigneeId: change.assigneeId,
          assignedAt: change.assigneeId ? change.at : null,
          status: change.next,
          lastActivityAt: change.at,
        },
      });
      if (count !== 1) return false;
      await tx.leadActivity.create({
        data: {
          leadId,
          actorId: change.actorId,
          type: 'ASSIGNMENT',
          body: change.note,
          fromStatus: change.expected,
          toStatus: change.next,
          createdAt: change.at,
        },
      });
      return true;
    });
  }

  async transition(leadId: string, change: StatusChange): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const closing = change.to === 'WON' || change.to === 'LOST';
      const { count } = await tx.lead.updateMany({
        where: { id: leadId, status: change.from },
        data: {
          status: change.to,
          lastActivityAt: change.at,
          closedAt: closing ? change.at : null,
          lostReason: change.to === 'LOST' ? (change.lostReason ?? null) : null,
        },
      });
      if (count !== 1) return false;
      if (change.to === 'CONTACTED') {
        await tx.lead.updateMany({ where: { id: leadId, firstContactedAt: null }, data: { firstContactedAt: change.at } });
      }
      await tx.leadActivity.create({
        data: {
          leadId,
          actorId: change.actorId,
          type: 'STATUS_CHANGE',
          body: change.to === 'LOST' ? [change.note, `Lý do: ${change.lostReason}`].filter(Boolean).join(' — ') : change.note,
          fromStatus: change.from,
          toStatus: change.to,
          createdAt: change.at,
        },
      });
      return true;
    });
  }

  async addActivity(
    leadId: string,
    input: { actorId: string; type: Extract<ActivityType, 'NOTE' | 'CALL'>; body: string; at: Date; markContacted: boolean },
  ): Promise<ActivityView> {
    return this.prisma.$transaction(async (tx) => {
      await tx.lead.update({ where: { id: leadId }, data: { lastActivityAt: input.at } });
      if (input.markContacted) {
        await tx.lead.updateMany({ where: { id: leadId, firstContactedAt: null }, data: { firstContactedAt: input.at } });
      }
      const row = await tx.leadActivity.create({
        data: { leadId, actorId: input.actorId, type: input.type, body: input.body, createdAt: input.at },
        include: { actor: PERSON },
      });
      return {
        id: row.id,
        type: row.type,
        body: row.body,
        fromStatus: row.fromStatus,
        toStatus: row.toStatus,
        actor: person(row.actor),
        createdAt: row.createdAt.toISOString(),
      };
    });
  }

  async createAppointment(input: NewAppointment, at: Date): Promise<{ id: string }> {
    return this.prisma.$transaction(async (tx) => {
      const appointment = await tx.appointment.create({ data: input, select: { id: true } });
      await tx.lead.update({ where: { id: input.leadId }, data: { lastActivityAt: at } });
      await tx.leadActivity.create({
        data: {
          leadId: input.leadId,
          actorId: input.createdById,
          type: 'APPOINTMENT',
          body: `Đặt lịch xem nhà lúc ${input.scheduledAt.toISOString()} tại ${input.location}`,
          createdAt: at,
        },
      });
      return appointment;
    });
  }

  async getAppointment(id: string): Promise<AppointmentRef | null> {
    const row = await this.prisma.appointment.findUnique({
      where: { id },
      select: { id: true, leadId: true, staffId: true, status: true, lead: { select: { assigneeId: true } } },
    });
    return row ? { id: row.id, leadId: row.leadId, staffId: row.staffId, status: row.status, assigneeId: row.lead.assigneeId } : null;
  }

  async updateAppointment(
    id: string,
    expected: AppointmentRef['status'],
    changes: AppointmentChanges,
    actorId: string,
    at: Date,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.appointment.updateMany({ where: { id, status: expected }, data: changes });
      if (count !== 1) return false;
      const row = await tx.appointment.findUniqueOrThrow({ where: { id }, select: { leadId: true } });
      await tx.lead.update({ where: { id: row.leadId }, data: { lastActivityAt: at } });
      const label =
        changes.status === 'COMPLETED' ? `Đã xem nhà. Kết quả: ${changes.outcome ?? ''}`
        : changes.status === 'CANCELLED' ? 'Hủy lịch hẹn'
        : changes.status === 'NO_SHOW' ? 'Khách không đến'
        : 'Cập nhật lịch hẹn';
      await tx.leadActivity.create({ data: { leadId: row.leadId, actorId, type: 'APPOINTMENT', body: label.slice(0, 2000), createdAt: at } });
      return true;
    });
  }

  async listAppointments(filter: AppointmentFilter): Promise<{ items: AppointmentView[]; total: number }> {
    const where: Prisma.AppointmentWhereInput = {
      ...(filter.staffId ? { staffId: filter.staffId } : {}),
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.leadId ? { leadId: filter.leadId } : {}),
      ...(filter.from || filter.to
        ? { scheduledAt: { ...(filter.from ? { gte: filter.from } : {}), ...(filter.to ? { lt: filter.to } : {}) } }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.appointment.findMany({
        where,
        include: APPOINTMENT_INCLUDE,
        orderBy: [{ scheduledAt: 'asc' }, { id: 'asc' }],
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
      }),
      this.prisma.appointment.count({ where }),
    ]);
    return { items: rows.map(toAppointment), total };
  }

  async createDeal(input: NewDeal, actorId: string, at: Date): Promise<{ id: string }> {
    return this.prisma.$transaction(async (tx) => {
      const deal = await tx.deal.create({
        data: {
          ...input,
          agreedPrice: BigInt(input.agreedPrice),
          depositAmount: input.depositAmount === null ? null : BigInt(input.depositAmount),
          commissionAmount: input.commissionAmount === null ? null : BigInt(input.commissionAmount),
        },
        select: { id: true },
      });
      await tx.lead.update({ where: { id: input.leadId }, data: { lastActivityAt: at } });
      await tx.leadActivity.create({
        data: { leadId: input.leadId, actorId, type: 'DEAL', body: `Ghi nhận giao dịch: ${input.agreedPrice.toLocaleString('vi-VN')} đ`, createdAt: at },
      });
      return deal;
    });
  }

  async getDeal(id: string): Promise<DealRef | null> {
    const row = await this.prisma.deal.findUnique({
      where: { id },
      select: { id: true, leadId: true, staffId: true, status: true, lead: { select: { assigneeId: true } } },
    });
    return row ? { id: row.id, leadId: row.leadId, staffId: row.staffId, status: row.status, assigneeId: row.lead.assigneeId } : null;
  }

  async updateDeal(id: string, expected: DealRef['status'], changes: DealChanges, actorId: string, at: Date): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.deal.updateMany({
        where: { id, status: expected },
        data: {
          ...(changes.status ? { status: changes.status } : {}),
          ...(changes.note !== undefined ? { note: changes.note } : {}),
          ...(changes.closedAt !== undefined ? { closedAt: changes.closedAt } : {}),
          ...(changes.agreedPrice !== undefined ? { agreedPrice: BigInt(changes.agreedPrice) } : {}),
        },
      });
      if (count !== 1) return false;
      const row = await tx.deal.findUniqueOrThrow({ where: { id }, select: { leadId: true } });
      await tx.lead.update({ where: { id: row.leadId }, data: { lastActivityAt: at } });
      const label = changes.status === 'COMPLETED' ? 'Giao dịch hoàn tất' : changes.status === 'CANCELLED' ? 'Giao dịch bị hủy' : 'Đã ký hợp đồng';
      await tx.leadActivity.create({ data: { leadId: row.leadId, actorId, type: 'DEAL', body: label, createdAt: at } });
      return true;
    });
  }

  async listDeals(filter: DealFilter): Promise<{ items: DealView[]; total: number }> {
    const where: Prisma.DealWhereInput = {
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.staffId ? { staffId: filter.staffId } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.deal.findMany({
        where,
        include: DEAL_INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
      }),
      this.prisma.deal.count({ where }),
    ]);
    return { items: rows.map(toDeal), total };
  }

  async stats(since: Date, now: Date, slaHours: number): Promise<CrmStats> {
    const created = { createdAt: { gte: since } };
    const slaCutoff = new Date(now.getTime() - slaHours * 3_600_000);
    const [byStatus, bySource, unassigned, overdue, upcoming, dealGroups, staffRows] = await this.prisma.$transaction([
      this.prisma.lead.groupBy({ by: ['status'], where: created, _count: { _all: true }, orderBy: { status: 'asc' } }),
      this.prisma.lead.groupBy({ by: ['source'], where: created, _count: { _all: true }, orderBy: { source: 'asc' } }),
      this.prisma.lead.count({ where: { assigneeId: null, status: { in: [...OPEN_STATUSES] } } }),
      // Lead mở chưa được liên hệ lần nào quá thời hạn SLA (tính từ lúc tạo).
      this.prisma.lead.count({ where: { firstContactedAt: null, status: { in: ['NEW', 'ASSIGNED'] }, createdAt: { lt: slaCutoff } } }),
      this.prisma.appointment.count({ where: { status: 'SCHEDULED', scheduledAt: { gte: now } } }),
      this.prisma.deal.groupBy({
        by: ['status'],
        where: created,
        _count: { _all: true },
        _sum: { agreedPrice: true, commissionAmount: true },
        orderBy: { status: 'asc' },
      }),
      this.prisma.$queryRaw<
        { staff_id: string; display_name: string | null; assigned: bigint; open: bigint; won: bigint; lost: bigint; avg_hours: number | null; appointments_completed: bigint; deals_value: bigint | null }[]
      >`
        SELECT u.id AS staff_id, p.display_name,
               count(l.id) AS assigned,
               count(l.id) FILTER (WHERE l.status NOT IN ('WON', 'LOST')) AS open,
               count(l.id) FILTER (WHERE l.status = 'WON') AS won,
               count(l.id) FILTER (WHERE l.status = 'LOST') AS lost,
               avg(EXTRACT(EPOCH FROM (l.first_contacted_at - l.assigned_at)) / 3600)
                   FILTER (WHERE l.first_contacted_at IS NOT NULL AND l.assigned_at IS NOT NULL
                           AND l.first_contacted_at >= l.assigned_at)::float8 AS avg_hours,
               (SELECT count(*) FROM appointments a
                 WHERE a.staff_id = u.id AND a.status = 'COMPLETED' AND a.scheduled_at >= ${since}) AS appointments_completed,
               (SELECT sum(d.agreed_price) FROM deals d
                 WHERE d.staff_id = u.id AND d.status = 'COMPLETED' AND d.created_at >= ${since}) AS deals_value
          FROM users u
          LEFT JOIN profiles p ON p.user_id = u.id
          JOIN leads l ON l.assignee_id = u.id AND l.created_at >= ${since}
         GROUP BY u.id, p.display_name
         ORDER BY assigned DESC`,
    ]);
    const tally = (rows: { _count: { _all?: number } | true | undefined }[], key: (row: never) => string) =>
      Object.fromEntries(rows.map((row) => [key(row as never), typeof row._count === 'object' ? (row._count._all ?? 0) : 0]));
    const statusCounts = tally(byStatus, (row: { status: string }) => row.status);
    const won = statusCounts.WON ?? 0;
    const lost = statusCounts.LOST ?? 0;
    const leads = Object.values(statusCounts).reduce((sum, value) => sum + value, 0);
    const completed = dealGroups.find((row) => row.status === 'COMPLETED');
    const dealCount = dealGroups.reduce((sum, row) => sum + (typeof row._count === 'object' ? (row._count._all ?? 0) : 0), 0);
    const staff: StaffPerformance[] = staffRows.map((row) => ({
      staff: { id: row.staff_id, displayName: row.display_name },
      assigned: Number(row.assigned),
      open: Number(row.open),
      won: Number(row.won),
      lost: Number(row.lost),
      avgFirstResponseHours: row.avg_hours === null ? null : Math.round(row.avg_hours * 10) / 10,
      appointmentsCompleted: Number(row.appointments_completed),
      dealsCompletedValue: Number(row.deals_value ?? 0),
    }));
    return {
      since: since.toISOString(),
      totals: { leads, won, lost, open: leads - won - lost, unassigned, overdue },
      byStatus: statusCounts,
      bySource: tally(bySource, (row: { source: string }) => row.source),
      conversionRate: won + lost > 0 ? Math.round((won / (won + lost)) * 1000) / 10 : null,
      upcomingAppointments: upcoming,
      deals: {
        count: dealCount,
        completed: completed && typeof completed._count === 'object' ? (completed._count._all ?? 0) : 0,
        completedValue: Number(completed?._sum?.agreedPrice ?? 0),
        commission: Number(completed?._sum?.commissionAmount ?? 0),
      },
      staff,
    };
  }

  async listingExists(listingId: string): Promise<boolean> {
    return (await this.prisma.listing.count({ where: { id: listingId } })) === 1;
  }
}
