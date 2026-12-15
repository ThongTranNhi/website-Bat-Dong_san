/**
 * Nạp 20 tin "Độc quyền" của trang chủ (thẻ .verified-card trong dist/index.html + PROPERTIES_DB
 * trong dist/app.js) thành tin đã duyệt thuộc bộ sưu tập "doc-quyen-asteria".
 *
 *   pnpm build && pnpm seed:website-showcase            # chỉ kiểm tra, không ghi gì
 *   pnpm build && pnpm seed:website-showcase --apply    # ghi vào database của DATABASE_URL
 *   --dist=<thư mục website>                            # mặc định ../../dist
 *
 * Cần chạy sau seed:website-catalog và seed:website-projects (dùng lại tài khoản hệ thống, khu vực,
 * danh mục và 4 chuyên viên thống nhất; script này không sửa các dữ liệu đó).
 * Chạy lại an toàn: tin đã có (theo slug) được bỏ qua. Mọi thứ ghi trong một transaction.
 * Không in giá trị biến môi trường hay chuỗi kết nối.
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { buildPgPoolConfig } from '../config/database-url.js';
import { loadEnvFiles, parseEnv } from '../config/env.js';
import { PrismaClient } from '../generated/prisma/client.js';
import { loadWebsiteProperties } from '../modules/real-estate/catalog-import/website-projects.js';
import {
  parseShowcaseCards,
  SHOWCASE_COLLECTION,
  websiteShowcase,
} from '../modules/real-estate/catalog-import/website-showcase.js';
import { CHECKLIST_ITEMS } from '../modules/real-estate/moderation/checklist.js';

/** Tài khoản hệ thống (bị vô hiệu hóa) đứng tên các tin nhập từ website; do seed:website-catalog tạo. */
const SYSTEM_EMAIL = 'website-catalog@asteria.invalid';

function argValue(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv
    .find((arg) => arg.startsWith(prefix))
    ?.slice(prefix.length);
}

async function main(): Promise<void> {
  const apply = process.argv.includes('--apply');
  const dist = resolve(argValue('dist') ?? '../../dist');
  const read = (file: string) => readFileSync(resolve(dist, file), 'utf8');

  const listings = websiteShowcase(
    loadWebsiteProperties(read('app.js')),
    parseShowcaseCards(read('index.html')),
  );
  const slugs = listings.map((listing) => listing.slug);

  loadEnvFiles();
  const config = parseEnv(process.env);
  const ca = config.database.sslCaPath
    ? readFileSync(config.database.sslCaPath, 'utf8')
    : undefined;
  const prisma = new PrismaClient({
    adapter: new PrismaPg(buildPgPoolConfig(config.database.url, ca)),
  });

  try {
    const system = await prisma.user.findUnique({
      where: { normalizedEmail: SYSTEM_EMAIL },
      select: { id: true, status: true },
    });
    if (!system || system.status !== 'DISABLED') {
      throw new Error(
        'Chưa có tài khoản hệ thống bị vô hiệu hóa: chạy seed:website-catalog trước',
      );
    }

    const categories = await prisma.category.findMany({
      where: {
        slug: { in: [...new Set(listings.map((l) => l.categorySlug))] },
      },
      select: {
        id: true,
        slug: true,
        isActive: true,
        allowedTransactionTypes: true,
      },
    });
    const categoryBySlug = new Map(categories.map((c) => [c.slug, c]));
    const locations = await prisma.location.findMany({
      where: {
        code: { in: [...new Set(listings.map((l) => l.locationCode))] },
      },
      select: { id: true, code: true, isActive: true },
    });
    const locationByCode = new Map(locations.map((l) => [l.code, l]));
    const advisors = await prisma.advisor.findMany({
      where: { code: { in: [...new Set(listings.map((l) => l.advisorCode))] } },
      select: { id: true, code: true, isActive: true },
    });
    const advisorByCode = new Map(advisors.map((a) => [a.code, a]));
    for (const listing of listings) {
      const category = categoryBySlug.get(listing.categorySlug);
      if (!category?.isActive) {
        throw new Error(`Danh mục ${listing.categorySlug} chưa có hoặc đã tắt`);
      }
      if (!category.allowedTransactionTypes.includes(listing.transactionType)) {
        throw new Error(
          `Danh mục ${listing.categorySlug} không cho phép ${listing.transactionType}`,
        );
      }
      if (!locationByCode.get(listing.locationCode)?.isActive) {
        throw new Error(`Khu vực ${listing.locationCode} chưa có hoặc đã tắt`);
      }
      if (!advisorByCode.get(listing.advisorCode)?.isActive) {
        throw new Error(
          `Chuyên viên ${listing.advisorCode} chưa có hoặc đã tắt`,
        );
      }
    }

    const existingRows = await prisma.listing.findMany({
      where: { slug: { in: slugs } },
      select: { slug: true, showcase: { select: { collection: true } } },
    });
    const foreign = existingRows.filter(
      (row) => row.showcase?.collection !== SHOWCASE_COLLECTION,
    );
    if (foreign.length > 0) {
      throw new Error(
        `Slug đã dùng cho tin khác: ${foreign.map((row) => row.slug).join(', ')}`,
      );
    }
    const existing = new Set(existingRows.map((row) => row.slug));
    const pending = listings.filter((listing) => !existing.has(listing.slug));

    console.log(
      `Website: ${listings.length} tin "Độc quyền" (bộ sưu tập ${SHOWCASE_COLLECTION}).`,
    );
    console.log(
      `Đã có trong database: ${existing.size} tin. Sẽ thêm: ${pending.length} tin.`,
    );
    if (!apply) {
      console.log('Chạy thử: không ghi gì. Thêm --apply để ghi.');
      return;
    }
    if (pending.length === 0) return;

    const rows = pending.map((listing) => ({
      listing,
      categoryId: categoryBySlug.get(listing.categorySlug)!.id,
      locationId: locationByCode.get(listing.locationCode)!.id,
      advisorId: advisorByCode.get(listing.advisorCode)!.id,
      propertyId: randomUUID(),
      listingId: randomUUID(),
      revisionId: randomUUID(),
    }));

    await prisma.$transaction(
      async (tx) => {
        await tx.property.createMany({
          data: rows.map(({ listing, categoryId, locationId, propertyId }) => ({
            id: propertyId,
            ownerId: system.id,
            categoryId,
            locationId,
            publicAddress: listing.revision.publicAddress,
            fullAddress: listing.revision.fullAddress,
            area: listing.revision.area,
            legalStatus: listing.revision.legalStatus,
          })),
        });
        // Tạo DRAFT trước vì listing PUBLISHED phải trỏ tới revision đã duyệt (tham chiếu vòng).
        await tx.listing.createMany({
          data: rows.map(({ listing, propertyId, listingId, advisorId }) => ({
            id: listingId,
            propertyId,
            memberId: system.id,
            transactionType: listing.transactionType,
            status: 'DRAFT' as const,
            slug: listing.slug,
            publishedAt: listing.publishedAt,
            isVerified: listing.isVerified,
            advisorId,
          })),
        });
        await tx.listingRevision.createMany({
          data: rows.map(
            ({ listing, listingId, revisionId, categoryId, locationId }) => ({
              id: revisionId,
              listingId,
              revisionNumber: 1,
              status: 'APPROVED' as const,
              categoryId,
              locationId,
              createdById: system.id,
              submittedAt: listing.publishedAt,
              ...listing.revision,
            }),
          ),
        });
        await tx.moderationDecision.createMany({
          data: rows.map(({ listing, revisionId }) => ({
            revisionId,
            moderatorId: system.id,
            decision: 'APPROVED' as const,
            checklist: CHECKLIST_ITEMS.map((code) => ({ code, passed: true })),
            internalNote:
              'Nhập từ băng chuyền "Độc quyền" đang hiển thị trên trang chủ website.',
            decidedAt: listing.publishedAt,
          })),
        });
        await tx.listingShowcase.createMany({
          data: rows.map(({ listing, listingId }) => ({
            listingId,
            ...listing.showcase,
            cardBadges: listing.showcase.cardBadges.map((badge) => ({
              kind: badge.kind,
              label: badge.label,
            })),
          })),
        });
        const listingIds = rows.map((row) => row.listingId);
        const published = await tx.$executeRaw`
          UPDATE "listings" AS l
          SET "status" = 'PUBLISHED',
              "current_approved_revision_id" = r."id",
              "submitted_at" = l."published_at",
              "updated_at" = now()
          FROM "listing_revisions" AS r
          WHERE r."listing_id" = l."id" AND l."id" = ANY(${listingIds}::uuid[])`;
        if (published !== rows.length) {
          throw new Error(`Chỉ công bố được ${published}/${rows.length} tin`);
        }
      },
      { timeout: 120_000, maxWait: 20_000 },
    );
    console.log(`Đã ghi: ${pending.length} tin "Độc quyền" mới.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  // Chỉ in thông báo lỗi, không in cấu hình hay chuỗi kết nối.
  console.error(error instanceof Error ? error.message : 'Lỗi không xác định');
  process.exit(1);
});
