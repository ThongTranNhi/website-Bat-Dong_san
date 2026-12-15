import { Controller, Get, Inject } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../identity/index.js';
import type { TransactionType } from '../shared/listing-types.js';
import { CATEGORY_GROUP_WEB, CategoriesRepository } from './categories.repository.js';

interface CategoryView {
  id: string;
  slug: string;
  name: string;
  allowedTransactionTypes: TransactionType[];
  /** Mã nhóm như website dùng: "ban", "thue" hoặc "du-an". */
  group: 'ban' | 'thue' | 'du-an';
  groupLabel: string;
  description: string | null;
}

@ApiTags('catalog')
@Public()
@Controller('categories')
export class CategoriesController {
  constructor(
    @Inject(CategoriesRepository)
    private readonly categories: CategoriesRepository,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Danh mục đang hoạt động theo thứ tự hiển thị (nhóm Bán / Cho thuê / Dự án)' })
  async list(): Promise<{ categories: CategoryView[] }> {
    const categories = await this.categories.listActive();
    return {
      categories: categories.map(({ id, slug, name, allowedTransactionTypes, group, description }) => ({
        id,
        slug,
        name,
        allowedTransactionTypes,
        group: CATEGORY_GROUP_WEB[group].slug,
        groupLabel: CATEGORY_GROUP_WEB[group].label,
        description,
      })),
    };
  }
}
