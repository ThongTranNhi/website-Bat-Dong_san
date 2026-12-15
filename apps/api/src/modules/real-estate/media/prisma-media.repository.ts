import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import type { ListingMedia } from '../../../generated/prisma/client.js';
import type { MediaRecord } from '../shared/listing-types.js';
import { MediaRepository, type NewMedia } from './media.repository.js';

function toMediaRecord(media: ListingMedia): MediaRecord {
  return {
    id: media.id,
    listingId: media.listingId,
    uploadedBy: media.uploadedBy,
    storageKey: media.storageKey,
    thumbKey: media.thumbKey,
    contentType: media.contentType,
    width: media.width,
    height: media.height,
    sizeBytes: media.sizeBytes,
    sha256: media.sha256,
    createdAt: media.createdAt,
    deletedAt: media.deletedAt,
  };
}

/** Hoàn tác transaction khi ảnh đang được revision đã gửi duyệt sử dụng. */
class MediaInUseError extends Error {}

@Injectable()
export class PrismaMediaRepository extends MediaRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    super();
  }

  async listForListing(listingId: string): Promise<MediaRecord[]> {
    const media = await this.prisma.listingMedia.findMany({
      where: { listingId, deletedAt: null },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return media.map(toMediaRecord);
  }

  async findInListing(
    listingId: string,
    mediaId: string,
  ): Promise<MediaRecord | null> {
    const media = await this.prisma.listingMedia.findFirst({
      where: { id: mediaId, listingId, deletedAt: null },
    });
    return media ? toMediaRecord(media) : null;
  }

  async create(media: NewMedia, now: Date): Promise<MediaRecord> {
    const created = await this.prisma.listingMedia.create({
      data: { ...media, createdAt: now },
    });
    return toMediaRecord(created);
  }

  async softDelete(mediaId: string, now: Date): Promise<boolean> {
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.listingRevisionMedia.deleteMany({
          where: { mediaId, revision: { status: 'DRAFT' } },
        });
        const deleted = await tx.listingMedia.updateMany({
          where: {
            id: mediaId,
            deletedAt: null,
            revisions: { none: {} },
          },
          data: { deletedAt: now },
        });
        if (deleted.count !== 1) throw new MediaInUseError();
      });
      return true;
    } catch (error) {
      if (error instanceof MediaInUseError) return false;
      throw error;
    }
  }

  async findPublic(mediaId: string, now: Date): Promise<MediaRecord | null> {
    const media = await this.prisma.listingMedia.findFirst({
      where: {
        id: mediaId,
        deletedAt: null,
        revisions: {
          some: {
            revision: {
              approvedListing: {
                is: {
                  status: 'PUBLISHED',
                  OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
                },
              },
            },
          },
        },
      },
    });
    return media ? toMediaRecord(media) : null;
  }
}
