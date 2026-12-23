-- =============================================================================
-- Migration: platform_operations (Business Demo)
-- Nội dung website (bài viết), báo cáo tin vi phạm, thông báo trong ứng dụng, cài đặt vận hành, nhật ký kiểm toán.
-- Chỉ THÊM kiểu enum, bảng và permission mới. Không đổi bảng / dữ liệu hiện có. Không seed dữ liệu nghiệp vụ.
--
-- Rollback (chạy tay):
--   DELETE FROM "role_permissions" WHERE "permission_id" IN (SELECT "id" FROM "permissions" WHERE "code" IN
--       ('content.articles.manage', 'platform.abuse_reports.manage', 'platform.notifications.send',
--        'platform.settings.manage', 'platform.audit_logs.read'));
--   DELETE FROM "role_permissions" rp USING "roles" r, "permissions" p WHERE rp."role_id" = r."id"
--       AND rp."permission_id" = p."id" AND r."code" = 'ADMIN' AND p."code" = 'identity.roles.assign';
--   DELETE FROM "permissions" WHERE "code" IN ('content.articles.manage', 'platform.abuse_reports.manage',
--       'platform.notifications.send', 'platform.settings.manage', 'platform.audit_logs.read');
--   DROP TABLE "audit_logs", "app_settings", "notifications", "abuse_reports", "articles";
--   DROP TYPE "abuse_report_status", "abuse_reason", "article_status";
--   DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261224100000_platform_operations';
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Phần 1 (sinh bởi prisma migrate diff, khớp prisma/schema.prisma)
-- -----------------------------------------------------------------------------
-- CreateEnum
CREATE TYPE "article_status" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "abuse_reason" AS ENUM ('FAKE_LISTING', 'WRONG_INFORMATION', 'ALREADY_SOLD', 'SCAM', 'SPAM', 'OTHER');

-- CreateEnum
CREATE TYPE "abuse_report_status" AS ENUM ('OPEN', 'RESOLVED', 'DISMISSED');

-- CreateTable
CREATE TABLE "articles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(160) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "summary" VARCHAR(500),
    "body" TEXT NOT NULL,
    "category" VARCHAR(60) NOT NULL,
    "cover_url" VARCHAR(500),
    "status" "article_status" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMPTZ(3),
    "author_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "articles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "abuse_reports" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "listing_id" UUID NOT NULL,
    "reason" "abuse_reason" NOT NULL,
    "detail" VARCHAR(1000),
    "reporter_id" UUID,
    "status" "abuse_report_status" NOT NULL DEFAULT 'OPEN',
    "resolution_note" VARCHAR(1000),
    "handled_by_id" UUID,
    "handled_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "abuse_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "type" VARCHAR(50) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "body" VARCHAR(2000),
    "link" VARCHAR(300),
    "sender_id" UUID,
    "read_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app_settings" (
    "key" VARCHAR(80) NOT NULL,
    "value" JSONB NOT NULL,
    "updated_by_id" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "app_settings_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "actor_id" UUID,
    "action" VARCHAR(60) NOT NULL,
    "target_type" VARCHAR(40),
    "target_id" VARCHAR(80),
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "articles_slug_key" ON "articles"("slug");

-- CreateIndex
CREATE INDEX "articles_status_published_at_idx" ON "articles"("status", "published_at");

-- CreateIndex
CREATE INDEX "abuse_reports_status_created_at_idx" ON "abuse_reports"("status", "created_at");

-- CreateIndex
CREATE INDEX "abuse_reports_listing_id_idx" ON "abuse_reports"("listing_id");

-- CreateIndex
CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "notifications_user_id_read_at_idx" ON "notifications"("user_id", "read_at");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

-- CreateIndex
CREATE INDEX "audit_logs_actor_id_created_at_idx" ON "audit_logs"("actor_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_target_idx" ON "audit_logs"("target_type", "target_id");

-- AddForeignKey
ALTER TABLE "articles" ADD CONSTRAINT "articles_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "abuse_reports" ADD CONSTRAINT "abuse_reports_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "abuse_reports" ADD CONSTRAINT "abuse_reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "abuse_reports" ADD CONSTRAINT "abuse_reports_handled_by_id_fkey" FOREIGN KEY ("handled_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app_settings" ADD CONSTRAINT "app_settings_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- -----------------------------------------------------------------------------
-- Phần 2 (viết tay): ràng buộc, quyền, RLS
-- -----------------------------------------------------------------------------

ALTER TABLE "articles" ADD CONSTRAINT "articles_slug_format_chk"
    CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE "articles" ADD CONSTRAINT "articles_published_chk"
    CHECK ("status" <> 'PUBLISHED' OR "published_at" IS NOT NULL);
ALTER TABLE "articles" ADD CONSTRAINT "articles_cover_url_chk"
    CHECK ("cover_url" IS NULL OR "cover_url" ~ '^(https://|/)');

ALTER TABLE "abuse_reports" ADD CONSTRAINT "abuse_reports_handled_chk"
    CHECK ("status" = 'OPEN' OR "handled_at" IS NOT NULL);

ALTER TABLE "notifications" ADD CONSTRAINT "notifications_link_chk"
    CHECK ("link" IS NULL OR ("link" LIKE '/%' AND "link" NOT LIKE '//%'));

ALTER TABLE "app_settings" ADD CONSTRAINT "app_settings_key_format_chk"
    CHECK ("key" ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$');

INSERT INTO "permissions" ("code", "name", "description", "created_at", "updated_at") VALUES
    ('content.articles.manage',        'Quản lý bài viết website', NULL, now(), now()),
    ('platform.abuse_reports.manage',  'Xử lý báo cáo vi phạm',    NULL, now(), now()),
    ('platform.notifications.send',    'Gửi thông báo cho tài khoản', NULL, now(), now()),
    ('platform.settings.manage',       'Chỉnh cài đặt vận hành',   NULL, now(), now()),
    ('platform.audit_logs.read',       'Xem nhật ký kiểm toán',    NULL, now(), now())
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
JOIN "permissions" p ON p."code" IN ('content.articles.manage', 'platform.abuse_reports.manage',
    'platform.notifications.send', 'platform.settings.manage', 'platform.audit_logs.read')
WHERE r."code" IN ('ADMIN', 'SUPER_ADMIN')
ON CONFLICT DO NOTHING;

-- ADMIN được tạo tài khoản nhân viên và đổi role nghiệp vụ (MEMBER / EMPLOYEE / TEAM_LEAD). Service chỉ cho gán role
-- thấp hơn người thao tác, nên ADMIN không thể tạo hay nâng ai lên ADMIN / SUPER_ADMIN.
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
JOIN "permissions" p ON p."code" = 'identity.roles.assign'
WHERE r."code" = 'ADMIN'
ON CONFLICT DO NOTHING;

-- Supabase: không cho truy cập bảng mới qua Data API (PostgREST). Quyền mặc định đã bị thu hồi ở
-- migration supabase_privilege_hardening; lệnh dưới đây là lớp bảo vệ thứ hai. Bỏ qua nếu không có các role này.
DO $$
DECLARE
    api_role text;
BEGIN
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
            EXECUTE format('REVOKE ALL ON TABLE "articles", "abuse_reports", "notifications", "app_settings", "audit_logs" FROM %I', api_role);
        END IF;
    END LOOP;
END
$$;

ALTER TABLE "articles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "abuse_reports" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "notifications" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;
