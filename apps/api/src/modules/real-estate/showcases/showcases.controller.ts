import { Controller, Get, Inject, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { Public } from '../../identity/index.js';
import { type ShowcaseView, toShowcaseView } from './showcase-views.js';
import { ShowcasesQuery } from './showcases.query.js';

const collectionSlugSchema = z
  .string()
  .max(40)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

/** Bộ sưu tập tin do doanh nghiệp tuyển chọn (ví dụ "Độc quyền Asteria" trên trang chủ). Không cần đăng nhập. */
@ApiTags('catalog')
@Public()
@Controller('collections')
export class ShowcasesController {
  constructor(
    @Inject(ShowcasesQuery) private readonly showcases: ShowcasesQuery,
  ) {}

  @Get(':collection')
  @ApiOperation({
    summary:
      'Tin đã duyệt trong một bộ sưu tập, theo thứ tự hiển thị (ví dụ doc-quyen-asteria)',
  })
  async list(
    @Param('collection', { schema: collectionSlugSchema }) collection: string,
  ): Promise<{ collection: string; items: ShowcaseView[] }> {
    const records = await this.showcases.listCollection(collection);
    return { collection, items: records.map(toShowcaseView) };
  }
}
