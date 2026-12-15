import type {
  ListingAggregate,
  ListingContent,
  ListingStatus,
  MemberListingStatus,
  Page,
  TransactionType,
} from '../shared/listing-types.js';

export interface NewListing {
  memberId: string;
  transactionType: TransactionType;
  content: ListingContent;
  now: Date;
}

export interface NewRevision {
  listingId: string;
  revisionNumber: number;
  createdById: string;
  content: ListingContent;
  now: Date;
}

export interface MemberListingFilter {
  /** EXPIRED: tin đã duyệt (PUBLISHED/HIDDEN) có expiresAt ≤ now. */
  status?: MemberListingStatus;
  now: Date;
  page: number;
  pageSize: number;
}

/**
 * Port ghi/đọc tin của thành viên. Mọi truy vấn đọc đều lọc theo memberId (chống IDOR).
 * Các thao tác chuyển trạng thái là cập nhật có điều kiện, trả false nếu trạng thái đã đổi.
 */
export abstract class ListingsRepository {
  /** Tạo property + listing (DRAFT) + revision 1 (DRAFT) trong một transaction. */
  abstract create(input: NewListing): Promise<ListingAggregate>;
  abstract findForMember(
    listingId: string,
    memberId: string,
  ): Promise<ListingAggregate | null>;
  abstract listForMember(
    memberId: string,
    filter: MemberListingFilter,
  ): Promise<Page<ListingAggregate>>;
  /** Sửa revision chỉ khi nó vẫn còn DRAFT (kể cả danh sách ảnh theo thứ tự). */
  abstract updateDraft(
    revisionId: string,
    content: ListingContent,
    now: Date,
  ): Promise<boolean>;
  /** Tạo revision DRAFT mới; false nếu số revision đã tồn tại (request khác vừa tạo). */
  abstract createRevision(input: NewRevision): Promise<boolean>;
  /** Revision DRAFT → SUBMITTED và cập nhật trạng thái listing, trong một transaction. */
  abstract submit(input: {
    listingId: string;
    revisionId: string;
    listingStatus: ListingStatus;
    now: Date;
  }): Promise<boolean>;
  /** Lưu trữ khi chưa lưu trữ và không có revision đang chờ duyệt. */
  abstract archive(listingId: string, now: Date): Promise<boolean>;
  /** Chuyển trạng thái giữa PUBLISHED và HIDDEN (có điều kiện); false nếu trạng thái đã đổi. */
  abstract setVisibility(
    listingId: string,
    from: 'PUBLISHED' | 'HIDDEN',
    to: 'PUBLISHED' | 'HIDDEN',
    now: Date,
  ): Promise<boolean>;
  /** Đặt hạn hiển thị mới khi tin vẫn ở trạng thái đã duyệt. */
  abstract renew(listingId: string, expiresAt: Date, now: Date): Promise<boolean>;
}
