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
