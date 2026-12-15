import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import {
  type AuthContext,
  CurrentAuth,
  Public,
  Roles,
} from '../../identity/index.js';
import { uuidParamSchema } from '../shared/pagination.js';
import { RealEstateError } from '../shared/real-estate-error.js';
import { LocalMediaStorage } from './local-media-storage.js';
import {
  ListingMediaService,
  type MediaView,
  type UploadedFile as UploadedImage,
} from './listing-media.service.js';
import { MediaStorage } from './media-storage.js';

/** Giới hạn cứng của multer (khớp config.media.maxUploadBytes); service kiểm tra lại theo cấu hình. */
const MULTER_LIMITS = { fileSize: 10 * 1024 * 1024, files: 1, fields: 0, parts: 2 };

const mediaQuerySchema = z.strictObject({
  size: z.enum(['large', 'thumb']).default('large'),
});
const localTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{1,200}\.\d{1,12}\.[A-Za-z0-9_-]{43}$/);

/** Ảnh của tin do thành viên quản lý. */
@ApiTags('member listings')
@ApiBearerAuth()
@Roles('MEMBER')
@Controller('me/listings/:listingId/media')
export class MemberListingMediaController {
  constructor(
    @Inject(ListingMediaService) private readonly media: ListingMediaService,
  ) {}

  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: MULTER_LIMITS }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
      required: ['file'],
    },
  })
  @ApiOperation({
    summary:
      'Tải một ảnh (JPG/PNG/WebP ≤ 10 MB); ảnh được bỏ metadata/GPS và chuyển sang WebP',
  })
  upload(
    @CurrentAuth() auth: AuthContext,
    @Param('listingId', { schema: uuidParamSchema }) listingId: string,
    @UploadedFile() file: UploadedImage | undefined,
  ): Promise<MediaView> {
    return this.media.upload(auth.user.id, listingId, file);
  }

  @Delete(':mediaId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Xóa ảnh khỏi kho ảnh của tin (không được khi ảnh thuộc bản đã gửi duyệt)',
  })
  remove(
    @CurrentAuth() auth: AuthContext,
    @Param('listingId', { schema: uuidParamSchema }) listingId: string,
    @Param('mediaId', { schema: uuidParamSchema }) mediaId: string,
  ): Promise<void> {
    return this.media.remove(auth.user.id, listingId, mediaId);
  }
}

/** Ảnh công khai: chuyển hướng tới URL ký, chỉ khi ảnh thuộc tin đang hiển thị. */
@ApiTags('public listings')
@Public()
@Controller('media')
export class PublicMediaController {
  constructor(
    @Inject(ListingMediaService) private readonly media: ListingMediaService,
    @Inject(MediaStorage) private readonly storage: MediaStorage,
  ) {}

  /** Chỉ có khi MEDIA_STORAGE=local (development): phục vụ tệp theo URL đã ký. */
  @Get('local/:token')
  @ApiOperation({ summary: 'Ảnh lưu local theo URL ký (chỉ development)' })
  async local(
    @Param('token', { schema: localTokenSchema }) token: string,
    @Res() response: Response,
  ): Promise<void> {
    const body =
      this.storage instanceof LocalMediaStorage
        ? await this.storage.readSigned(token)
        : null;
    if (!body) throw new RealEstateError('MEDIA_NOT_FOUND');
    response
      .status(HttpStatus.OK)
      .type('image/webp')
      .setHeader('Cache-Control', 'private, max-age=300')
      .setHeader('X-Content-Type-Options', 'nosniff')
      .send(body);
  }

  @Get(':mediaId')
  @ApiOperation({ summary: 'Ảnh của tin đang công khai (302 tới URL ký)' })
  async show(
    @Param('mediaId', { schema: uuidParamSchema }) mediaId: string,
    @Query({ schema: mediaQuerySchema }) query: z.infer<typeof mediaQuerySchema>,
    @Res() response: Response,
  ): Promise<void> {
    const url = await this.media.publicUrl(mediaId, query.size);
    // Cache ngắn hơn hạn URL ký để trình duyệt không giữ URL đã hết hạn.
    response.setHeader('Cache-Control', 'public, max-age=600');
    response.redirect(HttpStatus.FOUND, url);
  }
}
