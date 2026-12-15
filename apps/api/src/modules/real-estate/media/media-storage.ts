import { RealEstateError } from '../shared/real-estate-error.js';

/**
 * Kho tệp ảnh riêng tư. Không có URL công khai cố định: mọi lần đọc đều qua URL ký có thời hạn.
 * `key` do server sinh (listings/<listingId>/<mediaId>.webp), không bao giờ lấy từ request.
 */
export abstract class MediaStorage {
  abstract put(key: string, body: Buffer, contentType: string): Promise<void>;
  /** URL đọc tạm thời, hết hạn sau `ttlSeconds`. */
  abstract signedUrl(key: string, ttlSeconds: number): Promise<string>;
  /** Xóa tệp; bỏ qua tệp không tồn tại. */
  abstract remove(keys: string[]): Promise<void>;
}

/** MEDIA_STORAGE=none: chưa cấu hình kho ảnh, mọi thao tác bị từ chối (fail closed). */
export class UnavailableMediaStorage extends MediaStorage {
  async put(): Promise<void> {
    throw new RealEstateError('MEDIA_STORAGE_UNAVAILABLE');
  }

  async signedUrl(): Promise<string> {
    throw new RealEstateError('MEDIA_STORAGE_UNAVAILABLE');
  }

  async remove(): Promise<void> {
    throw new RealEstateError('MEDIA_STORAGE_UNAVAILABLE');
  }
}

/** Key hợp lệ do server sinh; chặn path traversal ở adapter local. */
export const MEDIA_KEY_PATTERN =
  /^listings\/[0-9a-f-]{36}\/[0-9a-f-]{36}(-thumb)?\.webp$/;

export function mediaKeys(listingId: string, mediaId: string) {
  return {
    storageKey: `listings/${listingId}/${mediaId}.webp`,
    thumbKey: `listings/${listingId}/${mediaId}-thumb.webp`,
  };
}
