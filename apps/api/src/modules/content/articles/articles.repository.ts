export const ARTICLE_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const;
export type ArticleStatus = (typeof ARTICLE_STATUSES)[number];

export interface ArticleSummary {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  category: string;
  coverUrl: string | null;
  status: ArticleStatus;
  publishedAt: string | null;
  updatedAt: string;
  author: { id: string; displayName: string | null };
}

export interface ArticleDetail extends ArticleSummary {
  body: string;
  createdAt: string;
}

export interface ArticleInput {
  slug: string;
  title: string;
  summary: string | null;
  body: string;
  category: string;
  coverUrl: string | null;
}

export interface ArticleFilter {
  q?: string;
  status?: ArticleStatus;
  category?: string;
  page: number;
  pageSize: number;
}

export abstract class ArticlesRepository {
  abstract list(filter: ArticleFilter): Promise<{ items: ArticleSummary[]; total: number }>;
  abstract findById(id: string): Promise<ArticleDetail | null>;
  /** Chỉ bài đang PUBLISHED. */
  abstract findPublishedBySlug(slug: string): Promise<ArticleDetail | null>;
  /** null nếu slug đã dùng. */
  abstract create(input: ArticleInput & { authorId: string }): Promise<{ id: string } | null>;
  /** 'conflict' nếu slug mới đã dùng; false nếu không tồn tại. */
  abstract update(id: string, changes: Partial<ArticleInput>): Promise<boolean | 'conflict'>;
  abstract setStatus(id: string, status: ArticleStatus, publishedAt: Date | null): Promise<boolean>;
}
