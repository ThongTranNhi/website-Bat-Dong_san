import { Controller, Get, Inject, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { Public } from '../../identity/index.js';
import {
  type DistrictListingView,
  toDistrictListingView,
} from './district-listing-views.js';
import {
  DISTRICT_PAGE_SLUGS,
  DistrictListingsQuery,
  type DistrictPageSlug,
} from './district-listings.query.js';

const districtSlugSchema = z.enum(DISTRICT_PAGE_SLUGS);

/** Tin của các trang quận trên website. Không cần đăng nhập. */
@ApiTags('catalog')
@Public()
@Controller('districts')
export class DistrictListingsController {
  constructor(
    @Inject(DistrictListingsQuery)
    private readonly listings: DistrictListingsQuery,
  ) {}

  @Get(':district/listings')
  @ApiOperation({
    summary:
      'Tin đã duyệt của một trang quận (thao-dien, thu-thiem, phu-my-hung, quan-1), theo thứ tự trang',
  })
  async list(
    @Param('district', { schema: districtSlugSchema })
    district: DistrictPageSlug,
  ): Promise<{ district: DistrictPageSlug; items: DistrictListingView[] }> {
    const records = await this.listings.listByDistrict(district);
    return { district, items: records.map(toDistrictListingView) };
  }
}
