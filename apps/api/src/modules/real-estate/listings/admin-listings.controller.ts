import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { RequirePermissions } from '../../identity/index.js';
import { MODERATE_LISTINGS_PERMISSION } from '../moderation/moderation.controller.js';
import { paginationFields } from '../shared/pagination.js';
import {
  LISTING_STATUSES,
  type Page,
  TRANSACTION_TYPES,
  toPage,
} from '../shared/listing-types.js';
import {
  type AdminListingItem,
  AdminListingsQuery,
} from './admin-listings.query.js';

const adminListingQuerySchema = z.strictObject({
  q: z.string().trim().min(1).max(100).optional(),
  status: z.enum(LISTING_STATUSES).optional(),
  transactionType: z.enum(TRANSACTION_TYPES).optional(),
  memberId: z.uuid().optional(),
  ...paginationFields,
});

/** Bảng quản lý tin cho Admin: mọi trạng thái. Thao tác duyệt đi qua /moderation/revisions. */
@ApiTags('admin')
@ApiBearerAuth()
@RequirePermissions(MODERATE_LISTINGS_PERMISSION)
@Controller('admin/listings')
export class AdminListingsController {
  constructor(
    @Inject(AdminListingsQuery) private readonly listings: AdminListingsQuery,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Danh sách mọi tin (lọc trạng thái, loại giao dịch, thành viên; tìm tiêu đề / mã)',
  })
  async list(
    @Query({ schema: adminListingQuerySchema })
    query: z.infer<typeof adminListingQuerySchema>,
  ): Promise<Page<AdminListingItem>> {
    const { items, total } = await this.listings.list(query);
    return toPage(items, total, query.page, query.pageSize);
  }
}
