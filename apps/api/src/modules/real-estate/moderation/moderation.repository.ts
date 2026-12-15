import type { DecisionPlan } from '../listings/listing-state.js';
import type { MapPin } from '../listings/map-pin.js';
import type {
  ChecklistEntry,
  DecisionRecord,
  DecisionType,
  ListingRecord,
  Page,
  ReasonCode,
  RevisionRecord,
  TransactionType,
} from '../shared/listing-types.js';

export interface ModerationQueueItem {
  revisionId: string;
  listingId: string;
  revisionNumber: number;
  title: string;
  memberId: string;
  transactionType: TransactionType;
  submittedAt: Date;
  /** true khi tin đang công khai và đây là bản cập nhật. */
  isUpdateOfPublishedListing: boolean;
}

export interface ReviewRecord {
  listing: ListingRecord;
  revision: RevisionRecord;
  approvedRevision: RevisionRecord | null;
  /** Lịch sử quyết định của listing, mới nhất trước. */
  decisions: DecisionRecord[];
}

export interface DecisionWrite {
  listingId: string;
  revisionId: string;
  moderatorId: string;
  decision: DecisionType;
  reasonCode: ReasonCode | null;
  checklist: ChecklistEntry[];
  internalNote: string | null;
  memberFeedback: string | null;
  plan: DecisionPlan;
  /** Chỉ khi duyệt: slug gán cho listing nếu listing chưa có slug. */
  slug: string | null;
  /** Chỉ khi duyệt: thời điểm công khai lần đầu (giữ nguyên nếu đã từng công khai). */
  publishedAt: Date | null;
  /** Chỉ khi duyệt: dữ liệu công khai tính từ revision; null = giữ nguyên giá trị đang có. */
  publication: {
    photoUrls: string[] | null;
    mapPin: MapPin | null;
    expiresAt: Date;
  } | null;
  now: Date;
}

export type DecisionResult = 'recorded' | 'already-decided' | 'slug-taken';

export abstract class ModerationRepository {
  /** Revision đang chờ duyệt, cũ nhất trước. */
  abstract listQueue(
    page: number,
    pageSize: number,
  ): Promise<Page<ModerationQueueItem>>;
  abstract findForReview(revisionId: string): Promise<ReviewRecord | null>;
  /**
   * Ghi quyết định trong một transaction: revision SUBMITTED → trạng thái mới (có điều kiện), lưu quyết định,
   * cập nhật listing; khi duyệt thì chuyển revision cũ sang SUPERSEDED và đồng bộ property.
   * Trả 'already-decided' nếu request khác đã quyết định trước; 'slug-taken' nếu slug bị trùng.
   */
  abstract recordDecision(input: DecisionWrite): Promise<DecisionResult>;
}
