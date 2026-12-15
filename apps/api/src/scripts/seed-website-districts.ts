/**
 * Nạp tin của 4 trang quận (dist/district-data.js: Thảo Điền, Thủ Thiêm, Phú Mỹ Hưng, Quận 1)
 * thành tin đã duyệt có xếp đặt trang quận.
 *
 *   pnpm build && pnpm seed:website-districts            # chỉ kiểm tra, không ghi gì
 *   pnpm build && pnpm seed:website-districts --apply    # ghi vào database của DATABASE_URL
 *   --dist=<thư mục website>                             # mặc định ../../dist
 *
 * Cần chạy sau seed:website-catalog (dùng lại tài khoản hệ thống, khu vực và danh mục; script này
 * không sửa các dữ liệu đó). Tin trang quận không có chuyên viên.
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
import {
  loadWebsiteDistricts,
  websiteDistrictListings,
} from '../modules/real-estate/catalog-import/website-districts.js';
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
  const listings = websiteDistrictListings(
    loadWebsiteDistricts(
      readFileSync(resolve(dist, 'district-data.js'), 'utf8'),
    ),
  );
  const slugs = listings.map((listing) => listing.slug);
  const perDistrict = new Map<string, number>();
  for (const listing of listings) {
    const slug = listing.placement.districtSlug;
    perDistrict.set(slug, (perDistrict.get(slug) ?? 0) + 1);
  }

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
    }

    const existingRows = await prisma.listing.findMany({
      where: { slug: { in: slugs } },
      select: {
        slug: true,
        districtPlacement: { select: { listingId: true } },
      },
    });
    const foreign = existingRows.filter((row) => !row.districtPlacement);
    if (foreign.length > 0) {
      throw new Error(
        `Slug đã dùng cho tin khác: ${foreign.map((row) => row.slug).join(', ')}`,
      );
    }
    const existing = new Set(existingRows.map((row) => row.slug));
    const pending = listings.filter((listing) => !existing.has(listing.slug));

    console.log(
      `Website: ${listings.length} tin trang quận (${[...perDistrict]
        .map(([slug, count]) => `${slug} ${count}`)
        .join(', ')}).`,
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
            bedrooms: listing.revision.bedrooms,
            bathrooms: listing.revision.bathrooms,
            legalStatus: listing.revision.legalStatus,
          })),
        });
        // Tạo DRAFT trước vì listing PUBLISHED phải trỏ tới revision đã duyệt (tham chiếu vòng).
        await tx.listing.createMany({
          data: rows.map(({ listing, propertyId, listingId }) => ({
            id: listingId,
            propertyId,
            memberId: system.id,
            transactionType: listing.transactionType,
            status: 'DRAFT' as const,
            slug: listing.slug,
            publishedAt: listing.publishedAt,
            code: listing.code,
            isVerified: listing.isVerified,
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
              'Nhập từ tin đang hiển thị trên trang quận của website (district-data.js).',
            decidedAt: listing.publishedAt,
          })),
        });
        await tx.listingDistrictPlacement.createMany({
          data: rows.map(({ listing, listingId }) => ({
            listingId,
            ...listing.placement,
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
    console.log(`Đã ghi: ${pending.length} tin trang quận mới.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  // Chỉ in thông báo lỗi, không in cấu hình hay chuỗi kết nối.
  console.error(error instanceof Error ? error.message : 'Lỗi không xác định');
  process.exit(1);
});
