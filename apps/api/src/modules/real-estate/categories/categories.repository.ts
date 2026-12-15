import type { TransactionType } from '../shared/listing-types.js';

export const CATEGORY_GROUPS = ['SALE', 'RENT', 'PROJECT'] as const;
export type CategoryGroup = (typeof CATEGORY_GROUPS)[number];

/** Mã nhóm và tên nhóm đúng như website đang dùng (dist/catalog-data.js, category.html?group=...). */
export const CATEGORY_GROUP_WEB: Record<
  CategoryGroup,
  { slug: 'ban' | 'thue' | 'du-an'; label: string }
> = {
  SALE: { slug: 'ban', label: 'Nhà đất bán' },
  RENT: { slug: 'thue', label: 'Nhà đất cho thuê' },
  PROJECT: { slug: 'du-an', label: 'Dự án' },
};

export const WEB_GROUP_TO_CATEGORY_GROUP: Record<
  'ban' | 'thue' | 'du-an',
  CategoryGroup
> = {
  ban: 'SALE',
  thue: 'RENT',
  'du-an': 'PROJECT',
};

export interface CategoryRecord {
  id: string;
  slug: string;
  name: string;
  allowedTransactionTypes: TransactionType[];
  group: CategoryGroup;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
}

export abstract class CategoriesRepository {
  /** Category đang hoạt động, theo thứ tự hiển thị. */
  abstract listActive(): Promise<CategoryRecord[]>;
  abstract findById(id: string): Promise<CategoryRecord | null>;
}
