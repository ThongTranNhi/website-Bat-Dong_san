import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/index.js';
import { AdminArticlesController, PublicArticlesController } from './articles/articles.controller.js';
import { ArticlesRepository } from './articles/articles.repository.js';
import { PrismaArticlesRepository } from './articles/prisma-articles.repository.js';

/** Nội dung website do doanh nghiệp quản lý (bài viết tin tức / thị trường). */
@Module({
  imports: [IdentityModule],
  controllers: [PublicArticlesController, AdminArticlesController],
  providers: [{ provide: ArticlesRepository, useClass: PrismaArticlesRepository }],
})
export class ContentModule {}
