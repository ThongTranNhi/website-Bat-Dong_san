import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  type ContactRecord,
  type DuplicateLeadProbe,
  type LeadListFilter,
  type LeadListItem,
  LeadsRepository,
  type NewLead,
} from './leads.repository.js';

const CONTACT_SELECT = { id: true, fullName: true, phone: true, email: true } as const;

/** Mã lỗi Prisma khi vi phạm ràng buộc unique. */
const UNIQUE_VIOLATION = 'P2002';

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: unknown }).code === UNIQUE_VIOLATION
  );
}

@Injectable()
export class PrismaLeadsRepository extends LeadsRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    super();
  }

  async findPublishedListingId(slug: string): Promise<string | null> {
    const listing = await this.prisma.listing.findFirst({
      // Chỉ tin đang hiển thị (chưa hết hạn) nhận yêu cầu tư vấn.
      where: {
        slug,
        status: 'PUBLISHED',
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      select: { id: true },
    });
    return listing?.id ?? null;
  }

  async findOrCreateContact(input: {
    fullName: string;
    phone: string;
    email: string | null;
  }): Promise<ContactRecord> {
    const existing = await this.prisma.contact.findUnique({
      where: { phone: input.phone },
      select: CONTACT_SELECT,
    });
    if (existing) return this.fillMissingEmail(existing, input.email);

    try {
      return await this.prisma.contact.create({
        data: { fullName: input.fullName, phone: input.phone, email: input.email },
        select: CONTACT_SELECT,
      });
    } catch (error) {
      // Hai yêu cầu cùng số điện thoại đến đồng thời: yêu cầu thua dùng Contact vừa được tạo.
      if (!isUniqueViolation(error)) throw error;
      const created = await this.prisma.contact.findUniqueOrThrow({
        where: { phone: input.phone },
        select: CONTACT_SELECT,
      });
      return this.fillMissingEmail(created, input.email);
    }
  }

  private async fillMissingEmail(contact: ContactRecord, email: string | null): Promise<ContactRecord> {
    if (contact.email || !email) return contact;
    // Điều kiện email IS NULL tránh ghi đè email do yêu cầu khác vừa bổ sung.
    await this.prisma.contact.updateMany({
      where: { id: contact.id, email: null },
      data: { email },
    });
    return { ...contact, email };
  }

  async hasRecentDuplicate(probe: DuplicateLeadProbe): Promise<boolean> {
    const duplicate = await this.prisma.lead.findFirst({
      where: {
        contactId: probe.contactId,
        source: probe.source,
        listingId: probe.listingId,
        interest: probe.interest,
        createdAt: { gte: probe.createdAfter },
      },
      select: { id: true },
    });
    return duplicate !== null;
  }

  createLead(lead: NewLead): Promise<{ id: string }> {
    return this.prisma.lead.create({ data: lead, select: { id: true } });
  }

  async list(filter: LeadListFilter): Promise<{ items: LeadListItem[]; totalItems: number }> {
    const where = {
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.source ? { source: filter.source } : {}),
    };
    const [rows, totalItems] = await this.prisma.$transaction([
      this.prisma.lead.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
        select: {
          id: true,
          source: true,
          status: true,
          interest: true,
          preferredSchedule: true,
          message: true,
          pagePath: true,
          consentVersion: true,
          consentedAt: true,
          createdAt: true,
          listing: { select: { slug: true } },
          contact: { select: CONTACT_SELECT },
        },
      }),
      this.prisma.lead.count({ where }),
    ]);

    const items = rows.map(({ listing, ...row }) => ({ ...row, listingSlug: listing?.slug ?? null }));
    return { items, totalItems };
  }
}
