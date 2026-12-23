import type {
  ListingStatus,
  PriceUnit,
  RevisionStatus,
  TransactionType,
} from '../shared/listing-types.js';

export interface AdminListingFilter {
  /** Tìm theo tiêu đề (bản mới nhất) hoặc mã tin. */
  q?: string;
  status?: ListingStatus;
  transactionType?: TransactionType;
  memberId?: string;
  page: number;
  pageSize: number;
}

/** Một dòng trong bảng quản lý tin của Admin. Không có địa chỉ chi tiết hay thông tin liên hệ. */
export interface AdminListingItem {
  id: string;
  code: string | null;
  status: ListingStatus;
  transactionType: TransactionType;
  slug: string | null;
  title: string | null;
  priceAmount: number | null;
  priceUnit: PriceUnit;
  area: number | null;
  member: { id: string; displayName: string | null };
  revisionNumber: number;
  revisionStatus: RevisionStatus;
  /** Revision mới nhất đang chờ duyệt (id dùng để mở màn kiểm duyệt). */
  pendingRevisionId: string | null;
  submittedAt: string | null;
  publishedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Truy vấn đọc cho Admin Dashboard: mọi tin (kể cả nháp, đã lưu trữ), mới cập nhật trước. */
export abstract class AdminListingsQuery {
  abstract list(
    filter: AdminListingFilter,
  ): Promise<{ items: AdminListingItem[]; total: number }>;
}
