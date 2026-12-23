export type RoleCode = 'MEMBER' | 'EMPLOYEE' | 'TEAM_LEAD' | 'ADMIN' | 'SUPER_ADMIN';
export type UserStatus = 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED' | 'DISABLED';
export type ListingStatus = 'DRAFT' | 'PENDING_REVIEW' | 'CHANGES_REQUESTED' | 'REJECTED' | 'PUBLISHED' | 'HIDDEN' | 'ARCHIVED';
export type TransactionType = 'SALE' | 'RENT';

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface CurrentUser {
  id: string;
  email: string | null;
  displayName: string;
  role: RoleCode;
  status: UserStatus;
}

export interface Overview {
  generatedAt: string;
  listingsByStatus: Record<string, number>;
  pendingModeration: number;
  membersByStatus: Record<string, number>;
  leadsByStatus: Record<string, number>;
  daily: { date: string; listings: number; leads: number; members: number }[];
}

export interface AdminListing {
  id: string;
  code: string | null;
  status: ListingStatus;
  transactionType: TransactionType;
  slug: string | null;
  title: string | null;
  priceAmount: number | null;
  priceUnit: 'TOTAL' | 'PER_MONTH';
  area: number | null;
  member: { id: string; displayName: string | null };
  revisionNumber: number;
  revisionStatus: string;
  pendingRevisionId: string | null;
  submittedAt: string | null;
  publishedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminUser {
  id: string;
  displayName: string;
  email: string | null;
  phone: string | null;
  status: UserStatus;
  roles: RoleCode[];
  emailVerified: boolean;
  phoneVerified: boolean;
  demo: { registered: boolean; emailStepDone: boolean; identityStepDone: boolean };
  loginLocked: boolean;
  deletionRequested: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface QueueItem {
  revisionId: string;
  listingId: string;
  revisionNumber: number;
  title: string;
  transactionType: TransactionType;
  submittedAt: string;
  isUpdateOfPublishedListing: boolean;
  member: { id: string; displayName: string | null };
}

export interface ListingContent {
  title: string | null;
  description: string | null;
  priceAmount: number | null;
  priceUnit: 'TOTAL' | 'PER_MONTH';
  isNegotiable: boolean;
  categoryId: string;
  locationId: string;
  publicAddress: string | null;
  area: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  floors: number | null;
  frontage: number | null;
  direction: string | null;
  legalStatus: string | null;
  fullAddress: string | null;
  latitude: number | null;
  longitude: number | null;
  ownerName: string | null;
  ownerPhone: string | null;
  noteForStaff: string | null;
  projectName?: string | null;
  mediaIds?: string[];
  [key: string]: unknown;
}

export interface RevisionView {
  id: string;
  revisionNumber: number;
  status: string;
  submittedAt: string | null;
  content: ListingContent;
}

export interface ReviewView {
  listing: { id: string; status: ListingStatus; transactionType: TransactionType; slug: string | null; publishedAt: string | null };
  member: { id: string; displayName: string | null } | null;
  revision: RevisionView;
  media: { id: string; url: string | null; thumbUrl: string | null; width: number; height: number }[];
  publishedRevision: RevisionView | null;
  history: {
    revisionNumber: number;
    decision: 'APPROVED' | 'REJECTED' | 'CHANGES_REQUESTED';
    reasonCode: string | null;
    memberFeedback: string | null;
    internalNote: string | null;
    checklist: { code: string; passed: boolean; note?: string }[];
    moderator: { id: string; displayName: string | null };
    decidedAt: string;
  }[];
}

export interface Lead {
  id: string;
  source: 'CONSULTATION' | 'VIEWING_REQUEST' | 'PRICE_LIST';
  status: string;
  listingSlug: string | null;
  interest: string | null;
  preferredSchedule: string | null;
  message: string | null;
  pagePath: string | null;
  createdAt: string;
  contact: { id: string; fullName: string; phone: string; email: string | null };
}

export interface Role {
  code: RoleCode;

  name: string;
  description: string | null;
  permissions: string[];
}

// ------------------------------------------------------------------ CRM

export type LeadStatus = 'NEW' | 'ASSIGNED' | 'CONTACTED' | 'QUALIFIED' | 'VIEWING_SCHEDULED' | 'NEGOTIATING' | 'WON' | 'LOST';
export type AppointmentStatus = 'SCHEDULED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
export type DealStatus = 'DEPOSITED' | 'CONTRACT_SIGNED' | 'COMPLETED' | 'CANCELLED';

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
  source: string;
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

export interface Activity {
  id: string;
  type: 'NOTE' | 'CALL' | 'STATUS_CHANGE' | 'ASSIGNMENT' | 'APPOINTMENT' | 'DEAL';
  body: string | null;
  fromStatus: LeadStatus | null;
  toStatus: LeadStatus | null;
  actor: Person | null;
  createdAt: string;
}

export interface Appointment {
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

export interface Deal {
  id: string;
  leadId: string;
  contactName: string;
  listing: ListingRef | null;
  transactionType: TransactionType;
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
  activities: Activity[];
  appointments: Appointment[];
  deals: Deal[];
}

export interface BoardColumn {
  status: LeadStatus;
  total: number;
  items: LeadSummary[];
}

export interface StaffMember {
  id: string;
  displayName: string;
  roles: RoleCode[];
}

export interface CrmStats {
  since: string;
  totals: { leads: number; won: number; lost: number; open: number; unassigned: number; overdue: number };
  byStatus: Record<string, number>;
  bySource: Record<string, number>;
  conversionRate: number | null;
  upcomingAppointments: number;
  deals: { count: number; completed: number; completedValue: number; commission: number };
  staff: {
    staff: Person;
    assigned: number;
    open: number;
    won: number;
    lost: number;
    avgFirstResponseHours: number | null;
    appointmentsCompleted: number;
    dealsCompletedValue: number;
  }[];
}

// ------------------------------------------------------------------ Vận hành nền tảng

export type ArticleStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export interface Article {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  category: string;
  coverUrl: string | null;
  status: ArticleStatus;
  publishedAt: string | null;
  updatedAt: string;
  author: Person;
}

export interface ArticleDetail extends Article {
  body: string;
  createdAt: string;
}

export interface AbuseReport {
  id: string;
  listing: ListingRef & { status: string };
  reason: string;
  detail: string | null;
  reporter: Person | null;
  status: 'OPEN' | 'RESOLVED' | 'DISMISSED';
  resolutionNote: string | null;
  handledBy: Person | null;
  handledAt: string | null;
  createdAt: string;
}

export interface SentNotification {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
  recipient: Person;
  sender: Person | null;
}

export interface Setting {
  key: string;
  label: string;
  group: string;
  public: boolean;
  value: unknown;
  defaultValue: unknown;
  isDefault: boolean;
  updatedAt: string | null;
  updatedBy: Person | null;
}

export interface AuditLog {
  id: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  metadata: Record<string, unknown> | null;
  actor: Person | null;
  createdAt: string;
}
