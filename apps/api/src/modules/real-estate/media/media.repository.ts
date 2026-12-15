import type { MediaRecord } from '../shared/listing-types.js';

export type NewMedia = Omit<MediaRecord, 'createdAt' | 'deletedAt'>;

/** Port kho ảnh của tin. Ảnh đã xóa (deletedAt) không bao giờ được trả về. */
export abstract class MediaRepository {
  abstract listForListing(listingId: string): Promise<MediaRecord[]>;
  abstract findInListing(
    listingId: string,
    mediaId: string,
  ): Promise<MediaRecord | null>;
  abstract create(media: NewMedia, now: Date): Promise<MediaRecord>;
  /**
   * Xóa mềm ảnh và gỡ khỏi các revision DRAFT, trong một transaction. Trả false (không đổi gì) nếu
   * ảnh đang thuộc revision đã gửi duyệt hoặc đã có quyết định (lịch sử kiểm duyệt phải giữ nguyên).
   */
  abstract softDelete(mediaId: string, now: Date): Promise<boolean>;
  /**
   * Ảnh thuộc revision đang công khai của một tin PUBLISHED chưa hết hạn; null nếu không công khai.
   */
  abstract findPublic(mediaId: string, now: Date): Promise<MediaRecord | null>;
}
