import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../identity/index.js';
import { WEB_GROUP_TO_CATEGORY_GROUP } from '../categories/categories.repository.js';
import type { Page } from '../shared/listing-types.js';
import {
  type PublicListingQuery,
  publicListingQuerySchema,
  publicSlugParamSchema,
} from './listing.schemas.js';
import type {
  PublicListingDetail,
  PublicListingSummary,
} from './listing-views.js';
import { PublicListingsService } from './public-listings.service.js';

/** Tin công khai: chỉ tin đã duyệt, không có thông tin liên hệ hay dữ liệu riêng của chủ nhà. */
@ApiTags('public listings')
@Public()
@Controller('listings')
export class PublicListingsController {
  constructor(
    @Inject(PublicListingsService)
    private readonly listings: PublicListingsService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Danh sách tin đã duyệt (lọc, sắp xếp, phân trang tối đa 50)',
  })
  list(
    @Query({ schema: publicListingQuerySchema }) query: PublicListingQuery,
  ): Promise<Page<PublicListingSummary>> {
    const { category, group, ...filter } = query;
    return this.listings.list({
      ...filter,
      categorySlug: category,
      categoryGroup: group ? WEB_GROUP_TO_CATEGORY_GROUP[group] : undefined,
    });
  }

  @Get(':slug')
  @ApiOperation({ summary: 'Chi tiết tin đã duyệt theo slug' })
  get(
    @Param('slug', { schema: publicSlugParamSchema }) slug: string,
  ): Promise<PublicListingDetail> {
    return this.listings.getBySlug(slug);
  }
}
