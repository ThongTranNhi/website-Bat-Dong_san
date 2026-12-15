import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { Roles } from '../../identity/index.js';
import { type GeocodeResult, Geocoder } from './geocoder.js';

const searchQuerySchema = z.strictObject({
  q: z.string().trim().min(3).max(200),
});
const reverseQuerySchema = z.strictObject({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

/**
 * Tìm địa chỉ cho trình đăng tin (bấm nút "Tìm", không gợi ý theo từng phím gõ).
 * Chỉ thành viên đăng nhập được dùng, để hạn chế lạm dụng hạn mức của OpenStreetMap.
 */
@ApiTags('geocoding')
@ApiBearerAuth()
@Roles('MEMBER')
@Controller('geocoding')
export class GeocodingController {
  constructor(@Inject(Geocoder) private readonly geocoder: Geocoder) {}

  @Get('search')
  @ApiOperation({ summary: 'Tìm tọa độ theo địa chỉ (OpenStreetMap, trong Việt Nam)' })
  search(
    @Query({ schema: searchQuerySchema }) query: z.infer<typeof searchQuerySchema>,
  ): Promise<GeocodeResult[]> {
    return this.geocoder.search(query.q);
  }

  @Get('reverse')
  @ApiOperation({ summary: 'Địa chỉ gần đúng của một tọa độ' })
  async reverse(
    @Query({ schema: reverseQuerySchema }) query: z.infer<typeof reverseQuerySchema>,
  ): Promise<{ result: GeocodeResult | null }> {
    return { result: await this.geocoder.reverse(query.lat, query.lng) };
  }
}
