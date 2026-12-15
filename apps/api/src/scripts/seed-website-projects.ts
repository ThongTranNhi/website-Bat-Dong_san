/**
 * Nạp các dự án đang hiển thị trên trang chủ website (PROPERTIES_DB trong dist/app.js, thẻ
 * "Dự án F1" trong dist/index.html) vào bảng projects.
 *
 *   pnpm build && pnpm seed:website-projects            # chỉ kiểm tra, không ghi gì
 *   pnpm build && pnpm seed:website-projects --apply    # ghi vào database của DATABASE_URL
 *   --dist=<thư mục website>                            # mặc định ../../dist
 *
 * Chạy lại an toàn: dự án đã có (theo slug) được bỏ qua; 4 chuyên viên thống nhất được upsert kèm ảnh
 * đại diện. Mọi thứ ghi trong một transaction. Không in giá trị biến môi trường hay chuỗi kết nối.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { buildPgPoolConfig } from '../config/database-url.js';
import { loadEnvFiles, parseEnv } from '../config/env.js';
import { PrismaClient } from '../generated/prisma/client.js';
import {
  loadWebsiteCatalog,
  websiteAdvisors,
  websiteItems,
} from '../modules/real-estate/catalog-import/website-catalog.js';
import {
  advisorAvatars,
  assertCanonicalAdvisors,
  loadWebsiteProperties,
  parseProjectCards,
  websiteProjects,
} from '../modules/real-estate/catalog-import/website-projects.js';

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

  const advisors = websiteAdvisors(
    websiteItems(loadWebsiteCatalog(read('catalog-data.js'))),
  );
  assertCanonicalAdvisors(advisors);
  const avatars = advisorAvatars();
  const projects = websiteProjects(
    loadWebsiteProperties(read('app.js')),
    parseProjectCards(read('index.html')),
  );

  loadEnvFiles();
  const config = parseEnv(process.env);
  const ca = config.database.sslCaPath
    ? readFileSync(config.database.sslCaPath, 'utf8')
    : undefined;
  const prisma = new PrismaClient({
    adapter: new PrismaPg(buildPgPoolConfig(config.database.url, ca)),
  });

  try {
    const existing = new Set(
      (
        await prisma.project.findMany({
          where: { slug: { in: projects.map((p) => p.slug) } },
          select: { slug: true },
        })
      ).map((row) => row.slug),
    );
    const pending = projects.filter((p) => !existing.has(p.slug));

    console.log(
      `Website: ${projects.length} dự án (${projects.filter((p) => p.homepageOrder !== null).length} thẻ trang chủ), ${avatars.size} chuyên viên thống nhất.`,
    );
    console.log(
      `Đã có trong database: ${existing.size} dự án. Sẽ thêm: ${pending.length} dự án.`,
    );
    if (!apply) {
      console.log('Chạy thử: không ghi gì. Thêm --apply để ghi.');
      return;
    }

    await prisma.$transaction(
      async (tx) => {
        const advisorIds = new Map<string, string>();
        for (const advisor of advisors) {
          const data = {
            name: advisor.name,
            phone: advisor.phone,
            title: advisor.title,
            sortOrder: advisor.sortOrder,
            isActive: true,
            avatarUrl: avatars.get(advisor.code) ?? null,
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
        await tx.project.createMany({
          data: pending.map(({ advisorCode, cardBadges, ...project }) => {
            const advisorId = advisorIds.get(advisorCode);
            if (!advisorId)
              throw new Error(
                `Dự án ${project.slug}: thiếu chuyên viên ${advisorCode}`,
              );
            return {
              ...project,
              advisorId,
              cardBadges: cardBadges.map(({ kind, label }) => ({
                kind,
                label,
              })),
            };
          }),
        });
      },
      { timeout: 60_000, maxWait: 20_000 },
    );
    console.log(
      `Đã ghi: ${pending.length} dự án mới; cập nhật ${advisors.length} chuyên viên.`,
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
