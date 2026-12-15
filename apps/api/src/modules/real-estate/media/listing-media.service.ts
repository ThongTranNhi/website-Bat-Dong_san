import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { APP_CONFIG } from '../../../config/app-config.token.js';
import type { AppConfig } from '../../../config/env.js';
import { Clock } from '../../identity/index.js';
import { ListingsRepository } from '../listings/listings.repository.js';
import type { MediaRecord } from '../shared/listing-types.js';
import { RealEstateError } from '../shared/real-estate-error.js';
import { processListingImage } from './image-processor.js';
import { MediaRepository } from './media.repository.js';
import { MediaStorage, mediaKeys } from './media-storage.js';

export interface UploadedFile {
  buffer: Buffer;
  size: number;
}

/** Ảnh trả cho thành viên sở hữu hoặc nhân viên kiểm duyệt; URL ký hết hạn sau ít phút. */
export interface MediaView {
  id: string;
  url: string | null;
  thumbUrl: string | null;
  width: number;
  height: number;
  createdAt: string;
}

export type MediaSize = 'large' | 'thumb';

/** Đường dẫn công khai ổn định của một ảnh (chuyển hướng tới URL ký khi tin đang công khai). */
export function publicMediaPath(mediaId: string): string {
  return `/api/v1/media/${mediaId}`;
}

/**
 * Kho ảnh của tin: tải lên (kiểm tra, bỏ metadata, chuẩn hóa WebP), xóa, cấp URL ký.
 * Ảnh chỉ công khai khi thuộc revision đang hiển thị của tin đã duyệt.
 */
@Injectable()
export class ListingMediaService {
  private readonly logger = new Logger(ListingMediaService.name);

  constructor(
    @Inject(MediaRepository) private readonly media: MediaRepository,
    @Inject(MediaStorage) private readonly storage: MediaStorage,
    @Inject(ListingsRepository) private readonly listings: ListingsRepository,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async upload(
    memberId: string,
    listingId: string,
    file: UploadedFile | undefined,
  ): Promise<MediaView> {
    if (!file || file.size === 0) throw new RealEstateError('MEDIA_REQUIRED');
    const limits = this.config.media;
    if (file.size > limits.maxUploadBytes)
      throw new RealEstateError('MEDIA_TOO_LARGE');
    await this.assertEditableListing(memberId, listingId);

    const image = await processListingImage(file.buffer, limits);
    const existing = await this.media.listForListing(listingId);
    const duplicate = existing.find((media) => media.sha256 === image.sha256);
    if (duplicate) return this.toView(duplicate);
    if (existing.length >= limits.maxPerListing)
      throw new RealEstateError('MEDIA_LIMIT_REACHED');

    const id = randomUUID();
    const keys = mediaKeys(listingId, id);
    await this.storage.put(keys.storageKey, image.large, image.contentType);
    try {
      await this.storage.put(keys.thumbKey, image.thumb, image.contentType);
      const created = await this.media.create(
        {
          id,
          listingId,
          uploadedBy: memberId,
          ...keys,
          contentType: image.contentType,
          width: image.width,
          height: image.height,
          sizeBytes: image.large.length,
          sha256: image.sha256,
        },
        this.clock.now(),
      );
      return this.toView(created);
    } catch (error) {
      await this.removeFiles([keys.storageKey, keys.thumbKey]);
      throw error;
    }
  }

  async remove(
    memberId: string,
    listingId: string,
    mediaId: string,
  ): Promise<void> {
    await this.assertEditableListing(memberId, listingId);
    const media = await this.media.findInListing(listingId, mediaId);
    if (!media) throw new RealEstateError('MEDIA_NOT_FOUND');
    if (!(await this.media.softDelete(mediaId, this.clock.now())))
      throw new RealEstateError('MEDIA_IN_USE');
    await this.removeFiles([media.storageKey, media.thumbKey]);
  }

  /** Kho ảnh của tin (cho thành viên sở hữu hoặc nhân viên kiểm duyệt). */
  async viewsFor(listingId: string): Promise<MediaView[]> {
    const media = await this.media.listForListing(listingId);
    return Promise.all(media.map((item) => this.toView(item)));
  }

  /** Ảnh thu nhỏ theo id (key suy ra từ id, không cần đọc database). */
  thumbUrl(listingId: string, mediaId: string): Promise<string | null> {
    return this.trySign(
      mediaKeys(listingId, mediaId).thumbKey,
      this.config.media.signedUrlTtlSeconds,
    );
  }

  /** Id ảnh hợp lệ của tin (chưa xóa). */
  async idsOf(listingId: string): Promise<Set<string>> {
    const media = await this.media.listForListing(listingId);
    return new Set(media.map((item) => item.id));
  }

  /** URL ký cho ảnh công khai; ảnh không công khai được báo "không tìm thấy". */
  async publicUrl(mediaId: string, size: MediaSize): Promise<string> {
    const media = await this.media.findPublic(mediaId, this.clock.now());
    if (!media) throw new RealEstateError('MEDIA_NOT_FOUND');
    return this.storage.signedUrl(
      size === 'thumb' ? media.thumbKey : media.storageKey,
      this.config.media.signedUrlTtlSeconds,
    );
  }

  private async assertEditableListing(memberId: string, listingId: string) {
    const aggregate = await this.listings.findForMember(listingId, memberId);
    if (!aggregate) throw new RealEstateError('LISTING_NOT_FOUND');
    if (aggregate.listing.status === 'ARCHIVED')
      throw new RealEstateError('LISTING_INVALID_STATE');
  }

  private async toView(media: MediaRecord): Promise<MediaView> {
    const ttl = this.config.media.signedUrlTtlSeconds;
    const [url, thumbUrl] = await Promise.all([
      this.trySign(media.storageKey, ttl),
      this.trySign(media.thumbKey, ttl),
    ]);
    return {
      id: media.id,
      url,
      thumbUrl,
      width: media.width,
      height: media.height,
      createdAt: media.createdAt.toISOString(),
    };
  }

  /** Kho ảnh tạm lỗi không làm hỏng cả trang quản lý tin: ảnh hiện "không tải được". */
  private async trySign(key: string, ttl: number): Promise<string | null> {
    try {
      return await this.storage.signedUrl(key, ttl);
    } catch {
      return null;
    }
  }

  private async removeFiles(keys: string[]) {
    try {
      await this.storage.remove(keys);
    } catch {
      // Tệp mồ côi không lộ dữ liệu (bucket riêng tư); ghi log để dọn sau.
      this.logger.warn(`Could not remove ${keys.length} media file(s)`);
    }
  }
}
