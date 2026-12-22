import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type AuthContext, CurrentAuth, RequireDemoVerification, Roles } from '../../identity/index.js';
import type { Page } from '../shared/listing-types.js';
import { uuidParamSchema } from '../shared/pagination.js';
import {
  type CreateListingBody,
  createListingBodySchema,
  type MemberListingQuery,
  memberListingQuerySchema,
  type UpdateListingBody,
  updateListingBodySchema,
} from './listing.schemas.js';
import type {
  MemberListingDetail,
  MemberListingSummary,
} from './listing-views.js';
import { MemberListingsService } from './member-listings.service.js';

/** Tin của chính thành viên. memberId lấy từ phiên đăng nhập; tin của người khác trả 404. */
@ApiTags('member listings')
@ApiBearerAuth()
@Roles('MEMBER')
@Controller('me/listings')
export class MemberListingsController {
  constructor(
    @Inject(MemberListingsService)
    private readonly listings: MemberListingsService,
  ) {}

  @Post()
  @RequireDemoVerification()
  @ApiOperation({
    summary: 'Tạo bản nháp (property + listing + revision 1)',
    description: 'DEMO_MODE: cần hoàn thành xác minh email + CCCD minh họa (403 DEMO_VERIFICATION_REQUIRED).',
  })
  create(
    @CurrentAuth() auth: AuthContext,
    @Body({ schema: createListingBodySchema }) body: CreateListingBody,
  ): Promise<MemberListingDetail> {
    return this.listings.create(auth.user.id, body);
  }

  @Get()
  @ApiOperation({
    summary: 'Danh sách tin của tôi (phân trang, lọc theo trạng thái)',
  })
  list(
    @CurrentAuth() auth: AuthContext,
    @Query({ schema: memberListingQuerySchema }) query: MemberListingQuery,
  ): Promise<Page<MemberListingSummary>> {
    return this.listings.list(auth.user.id, query);
  }

  @Get(':listingId')
  @ApiOperation({
    summary:
      'Chi tiết tin của tôi, gồm feedback kiểm duyệt dành cho thành viên',
  })
  get(
    @CurrentAuth() auth: AuthContext,
    @Param('listingId', { schema: uuidParamSchema }) listingId: string,
  ): Promise<MemberListingDetail> {
    return this.listings.get(auth.user.id, listingId);
  }

  @Patch(':listingId')
  @ApiOperation({
    summary:
      'Sửa bản nháp, hoặc tạo revision mới nếu revision trước đã có quyết định',
  })
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('listingId', { schema: uuidParamSchema }) listingId: string,
    @Body({ schema: updateListingBodySchema }) body: UpdateListingBody,
  ): Promise<MemberListingDetail> {
    return this.listings.update(auth.user.id, listingId, body);
  }

  @Post(':listingId/submit')
  @RequireDemoVerification()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Gửi revision đang soạn đi kiểm duyệt',
    description: 'DEMO_MODE: cần hoàn thành xác minh email + CCCD minh họa (403 DEMO_VERIFICATION_REQUIRED).',
  })
  submit(
    @CurrentAuth() auth: AuthContext,
    @Param('listingId', { schema: uuidParamSchema }) listingId: string,
  ): Promise<MemberListingDetail> {
    return this.listings.submit(auth.user.id, listingId);
  }

  @Post(':listingId/hide')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Tạm ẩn tin đang công khai' })
  hide(
    @CurrentAuth() auth: AuthContext,
    @Param('listingId', { schema: uuidParamSchema }) listingId: string,
  ): Promise<MemberListingDetail> {
    return this.listings.hide(auth.user.id, listingId);
  }

  @Post(':listingId/unhide')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Hiện lại tin đã ẩn (không cần duyệt lại)' })
  unhide(
    @CurrentAuth() auth: AuthContext,
    @Param('listingId', { schema: uuidParamSchema }) listingId: string,
  ): Promise<MemberListingDetail> {
    return this.listings.unhide(auth.user.id, listingId);
  }

  @Post(':listingId/renew')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Gia hạn 30 ngày khi tin đã hết hạn hoặc còn tối đa 3 ngày',
  })
  renew(
    @CurrentAuth() auth: AuthContext,
    @Param('listingId', { schema: uuidParamSchema }) listingId: string,
  ): Promise<MemberListingDetail> {
    return this.listings.renew(auth.user.id, listingId);
  }

  @Post(':listingId/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Lưu trữ tin (ẩn khỏi công khai); không được khi có revision chờ duyệt',
  })
  archive(
    @CurrentAuth() auth: AuthContext,
    @Param('listingId', { schema: uuidParamSchema }) listingId: string,
  ): Promise<MemberListingDetail> {
    return this.listings.archive(auth.user.id, listingId);
  }
}
