-- =============================================================================
-- Migration: listing_media_location
-- Đăng tin giai đoạn 2:
-- - listing_status: thêm HIDDEN (thành viên tạm ẩn tin đã duyệt).
-- - listings: thêm expires_at (hết hạn hiển thị; null = không hết hạn, dành cho dữ liệu website có sẵn).
-- - listing_revisions: thêm location_visibility (EXACT / APPROXIMATE, mặc định APPROXIMATE).
-- - Bảng mới listing_media (kho ảnh của tin, tệp nằm trong bucket riêng tư)
--   và listing_revision_media (ảnh của từng revision theo thứ tự).
--
-- Phần 1 do `prisma migrate diff` sinh từ prisma/schema.prisma.
-- Phần 2 viết tay: check constraint, hạn chế Data API, RLS.
--
-- Không có DROP TABLE / TRUNCATE / DELETE; dữ liệu cũ giữ nguyên. Toàn bộ chạy trong một transaction.
-- Check constraint so sánh "status"::text để không dùng giá trị enum vừa thêm trong cùng transaction.
-- =============================================================================

BEGIN;
-- CreateEnum
CREATE TYPE "location_visibility" AS ENUM ('EXACT', 'APPROXIMATE');

-- AlterEnum
ALTER TYPE "listing_status" ADD VALUE 'HIDDEN';

-- AlterTable
ALTER TABLE "listings" ADD COLUMN     "expires_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "listing_revisions" ADD COLUMN     "location_visibility" "location_visibility" NOT NULL DEFAULT 'APPROXIMATE';

-- CreateTable
CREATE TABLE "listing_media" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "listing_id" UUID NOT NULL,
    "uploaded_by" UUID NOT NULL,
    "storage_key" VARCHAR(255) NOT NULL,
    "thumb_key" VARCHAR(255) NOT NULL,
    "content_type" VARCHAR(50) NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "listing_media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "listing_revision_media" (
    "revision_id" UUID NOT NULL,
    "media_id" UUID NOT NULL,
    "position" SMALLINT NOT NULL,

    CONSTRAINT "listing_revision_media_pkey" PRIMARY KEY ("revision_id","media_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "listing_media_storage_key_key" ON "listing_media"("storage_key");

-- CreateIndex
CREATE UNIQUE INDEX "listing_media_thumb_key_key" ON "listing_media"("thumb_key");

-- CreateIndex
CREATE INDEX "listing_media_listing_id_created_at_idx" ON "listing_media"("listing_id", "created_at");

-- CreateIndex
CREATE INDEX "listing_media_uploaded_by_idx" ON "listing_media"("uploaded_by");

-- CreateIndex
CREATE INDEX "listing_revision_media_media_id_idx" ON "listing_revision_media"("media_id");

-- CreateIndex
CREATE UNIQUE INDEX "listing_revision_media_revision_id_position_key" ON "listing_revision_media"("revision_id", "position");

-- AddForeignKey
ALTER TABLE "listing_media" ADD CONSTRAINT "listing_media_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listing_media" ADD CONSTRAINT "listing_media_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listing_revision_media" ADD CONSTRAINT "listing_revision_media_revision_id_fkey" FOREIGN KEY ("revision_id") REFERENCES "listing_revisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listing_revision_media" ADD CONSTRAINT "listing_revision_media_media_id_fkey" FOREIGN KEY ("media_id") REFERENCES "listing_media"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- =============================================================================
-- Phần 2: viết tay
-- =============================================================================

-- Tin ẩn vẫn phải trỏ tới revision đã duyệt (hiện lại không cần duyệt lại).
ALTER TABLE "listings" ADD CONSTRAINT "listings_hidden_has_approved_revision_chk"
    CHECK ("status"::text <> 'HIDDEN'
           OR ("current_approved_revision_id" IS NOT NULL AND "slug" IS NOT NULL AND "published_at" IS NOT NULL));
ALTER TABLE "listings" ADD CONSTRAINT "listings_expires_after_published_chk"
    CHECK ("expires_at" IS NULL OR "published_at" IS NULL OR "expires_at" > "published_at");

ALTER TABLE "listing_media" ADD CONSTRAINT "listing_media_content_type_chk"
    CHECK ("content_type" IN ('image/webp', 'image/jpeg', 'image/png'));
ALTER TABLE "listing_media" ADD CONSTRAINT "listing_media_dimensions_chk"
    CHECK ("width" > 0 AND "height" > 0 AND "width" <= 10000 AND "height" <= 10000);
ALTER TABLE "listing_media" ADD CONSTRAINT "listing_media_size_chk"
    CHECK ("size_bytes" > 0 AND "size_bytes" <= 10485760);
ALTER TABLE "listing_media" ADD CONSTRAINT "listing_media_sha256_format_chk"
    CHECK ("sha256" ~ '^[0-9a-f]{64}$');

-- Tối đa 20 ảnh mỗi revision (position 0..19).
ALTER TABLE "listing_revision_media" ADD CONSTRAINT "listing_revision_media_position_chk"
    CHECK ("position" >= 0 AND "position" < 20);

-- Supabase: không cho truy cập bảng mới qua Data API (PostgREST); bỏ qua nếu không có role anon/authenticated.
DO $$
DECLARE
    api_role text;
    api_table text;
BEGIN
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
            FOREACH api_table IN ARRAY ARRAY['listing_media', 'listing_revision_media'] LOOP
                EXECUTE format('REVOKE ALL ON TABLE %I FROM %I', api_table, api_role);
            END LOOP;
        END IF;
    END LOOP;
END
$$;

-- RLS không kèm policy (giống các migration trước): chỉ owner hoặc role có BYPASSRLS truy cập được.
ALTER TABLE "listing_media" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "listing_revision_media" ENABLE ROW LEVEL SECURITY;

COMMIT;
