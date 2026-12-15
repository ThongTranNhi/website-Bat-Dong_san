/**
 * Nạp các tin đang hiển thị trên website (dist/catalog-data.js) vào database thành tin đã duyệt.
 *
 *   pnpm build && pnpm seed:website-catalog            # chỉ kiểm tra, không ghi gì
 *   pnpm build && pnpm seed:website-catalog --apply    # ghi vào database của DATABASE_URL
 *   --file=<đường dẫn catalog-data.js>                 # mặc định ../../dist/catalog-data.js
 *
 * Chạy lại an toàn: tin đã có (theo slug) được bỏ qua; location, chuyên viên và tài khoản hệ thống
 * được upsert. Mọi thứ ghi trong một transaction: lỗi giữa chừng thì không có gì được ghi.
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
  COMPANY_OWNER,
  loadWebsiteCatalog,
  locationForDistrict,
  type SeedLocation,
  toSeedListing,
  WEBSITE_PROVINCE,
  websiteAdvisors,
  websiteItems,
} from '../modules/real-estate/catalog-import/website-catalog.js';
import { CHECKLIST_ITEMS } from '../modules/real-estate/moderation/checklist.js';

/** Tài khoản hệ thống đứng tên các tin nhập từ website. Bị vô hiệu hóa, không đăng nhập được. */
const SYSTEM_EMAIL = 'website-catalog@asteria.invalid';
/** Không phải chuỗi băm hợp lệ: không mật khẩu nào khớp. */
const UNUSABLE_PASSWORD_HASH = '!website-catalog-system-account';
const PUBLISHED_FROM = new Date('2026-11-30T00:00:00.000Z');

function argValue(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv
    .find((arg) => arg.startsWith(prefix))
    ?.slice(prefix.length);
}

async function main(): Promise<void> {
  const apply = process.argv.includes('--apply');
  const file = resolve(argValue('file') ?? '../../dist/catalog-data.js');

  const catalog = loadWebsiteCatalog(readFileSync(file, 'utf8'));
  const items = websiteItems(catalog);
  const listings = items.map((item, index) =>
    toSeedListing(item, index, PUBLISHED_FROM),
  );
  const advisors = websiteAdvisors(items);
  const locations = new Map<string, SeedLocation>([
    [WEBSITE_PROVINCE.code, WEBSITE_PROVINCE],
  ]);
  for (const item of items) {
    const location = locationForDistrict(item.district);
    locations.set(location.code, location);
  }
  const slugs = listings.map((listing) => listing.slug);
  if (new Set(slugs).size !== slugs.length) {
    throw new Error('Có slug tin trùng nhau trong catalog-data.js');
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
    }

    const existing = new Set(
      (
        await prisma.listing.findMany({
          where: { slug: { in: slugs } },
          select: { slug: true },
        })
      ).map((row) => row.slug),
    );
    const pending = listings.filter((listing) => !existing.has(listing.slug));

    console.log(
      `Website: ${listings.length} tin, ${advisors.length} chuyên viên, ${locations.size} khu vực.`,
    );
    console.log(
      `Đã có trong database: ${existing.size} tin. Sẽ thêm: ${pending.length} tin.`,
    );
    if (!apply) {
      console.log('Chạy thử: không ghi gì. Thêm --apply để ghi.');
      return;
    }

    await prisma.$transaction(
      async (tx) => {
        const system = await tx.user.upsert({
          where: { normalizedEmail: SYSTEM_EMAIL },
          update: { status: 'DISABLED' },
          create: {
            email: SYSTEM_EMAIL,
            normalizedEmail: SYSTEM_EMAIL,
            passwordHash: UNUSABLE_PASSWORD_HASH,
            status: 'DISABLED',
          },
          select: { id: true },
        });

        const locationIds = new Map<string, string>();
        // Cấp tỉnh trước để cấp quận có parent.
        const ordered = [...locations.values()].sort(
          (a, b) =>
            Number(a.parentCode !== null) - Number(b.parentCode !== null),
        );
        for (const location of ordered) {
          const parentId = location.parentCode
            ? locationIds.get(location.parentCode)
            : null;
          if (location.parentCode && !parentId) {
            throw new Error(`Thiếu location cha ${location.parentCode}`);
          }
          const data = {
            slug: location.slug,
            name: location.name,
            level: location.level,
            parentId: parentId ?? null,
            isActive: true,
          };
          const row = await tx.location.upsert({
            where: { code: location.code },
            update: data,
            create: { code: location.code, ...data },
            select: { id: true },
          });
          locationIds.set(location.code, row.id);
        }

        const advisorIds = new Map<string, string>();
        for (const advisor of advisors) {
          const data = {
            name: advisor.name,
            phone: advisor.phone,
            title: advisor.title,
            sortOrder: advisor.sortOrder,
            isActive: true,
          };
          const row = await tx.advisor.upsert({
            where: { code: advisor.code },
            update: data,
            create: { code: advisor.code, ...data },
            select: { id: true },
          });
          advisorIds.set(advisor.code, row.id);
        }

        if (pending.length === 0) return;
        const rows = pending.map((listing) => {
          const categoryId = categoryBySlug.get(listing.categorySlug)!.id;
          const locationId = locationIds.get(listing.locationCode);
          const advisorId = advisorIds.get(listing.advisorCode);
          if (!locationId || !advisorId) {
            throw new Error(
              `Tin ${listing.slug}: thiếu location hoặc chuyên viên`,
            );
          }
          return {
            listing,
            categoryId,
            locationId,
            advisorId,
            propertyId: randomUUID(),
            listingId: randomUUID(),
            revisionId: randomUUID(),
          };
        });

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
            code: listing.code,
            badge: listing.badge,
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
              'Nhập từ dữ liệu đang hiển thị trên website (catalog-data.js).',
            decidedAt: listing.publishedAt,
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
    console.log(
      `Đã ghi: ${pending.length} tin mới. Chủ sở hữu hiển thị nội bộ: ${COMPANY_OWNER.name}.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  // Chỉ in thông báo lỗi, không in cấu hình hay chuỗi kết nối.
  console.error(error instanceof Error ? error.message : 'Lỗi không xác định');
  process.exit(1);
});
