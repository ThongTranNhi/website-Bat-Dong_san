import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  type CategoryRecord,
  CategoriesRepository,
} from './categories.repository.js';

const CATEGORY_SELECT = {
  id: true,
  slug: true,
  name: true,
  allowedTransactionTypes: true,
  group: true,
  description: true,
  sortOrder: true,
  isActive: true,
} as const;

@Injectable()
export class PrismaCategoriesRepository extends CategoriesRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    super();
  }

  listActive(): Promise<CategoryRecord[]> {
    return this.prisma.category.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: CATEGORY_SELECT,
    });
  }

  findById(id: string): Promise<CategoryRecord | null> {
    return this.prisma.category.findUnique({
      where: { id },
      select: CATEGORY_SELECT,
    });
  }
}
