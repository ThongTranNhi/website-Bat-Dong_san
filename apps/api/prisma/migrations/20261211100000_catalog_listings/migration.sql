-- =============================================================================
-- Migration: catalog_listings
-- Trường hiển thị tin đăng theo website: mã tin, nhãn, đã xác thực, chuyên viên phụ trách (listings);
-- tên dự án, điểm nổi bật, mô tả pháp lý, ảnh, tọa độ công khai cho bản đồ (listing_revisions);
-- bảng advisors (chuyên viên tư vấn công khai).
--
-- Phần 1 do `prisma migrate diff` sinh từ prisma/schema.prisma.
-- Phần 2 viết tay: check constraint, hạn chế Data API, RLS.
-- Không seed dữ liệu: tin mẫu của website được nạp bằng script riêng (src/scripts/seed-website-catalog.ts).
--
-- Không có DROP / TRUNCATE / DELETE; chỉ thêm cột cho phép NULL hoặc có giá trị mặc định.
-- Toàn bộ chạy trong một transaction.
-- =============================================================================

BEGIN;

-- AlterTable
ALTER TABLE "listings" ADD COLUMN     "advisor_id" UUID,
ADD COLUMN     "badge" VARCHAR(40),
ADD COLUMN     "code" VARCHAR(30),
ADD COLUMN     "is_verified" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "listing_revisions" ADD COLUMN     "highlights" VARCHAR(150),
ADD COLUMN     "legal_note" VARCHAR(255),
ADD COLUMN     "map_latitude" DECIMAL(9,6),
ADD COLUMN     "map_longitude" DECIMAL(9,6),
ADD COLUMN     "photo_urls" VARCHAR(500)[] DEFAULT ARRAY[]::VARCHAR(500)[],
ADD COLUMN     "project_name" VARCHAR(150);

-- CreateTable
CREATE TABLE "advisors" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(60) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "phone" VARCHAR(20) NOT NULL,
    "title" VARCHAR(100),
    "avatar_url" VARCHAR(500),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "advisors_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "advisors_code_key" ON "advisors"("code");

-- AddForeignKey
ALTER TABLE "listings" ADD CONSTRAINT "listings_advisor_id_fkey" FOREIGN KEY ("advisor_id") REFERENCES "advisors"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- =============================================================================
-- Phần 2 — viết tay
-- =============================================================================

-- CheckConstraints: advisors
ALTER TABLE "advisors" ADD CONSTRAINT "advisors_code_format_chk"
    CHECK ("code" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE "advisors" ADD CONSTRAINT "advisors_name_not_blank_chk"
    CHECK (length(btrim("name")) > 0);
ALTER TABLE "advisors" ADD CONSTRAINT "advisors_phone_format_chk"
    CHECK ("phone" ~ '^[0-9 .+]{8,20}$');

-- CheckConstraints: listings (trường hiển thị)
ALTER TABLE "listings" ADD CONSTRAINT "listings_code_not_blank_chk"
    CHECK ("code" IS NULL OR length(btrim("code")) > 0);
ALTER TABLE "listings" ADD CONSTRAINT "listings_badge_not_blank_chk"
    CHECK ("badge" IS NULL OR length(btrim("badge")) > 0);

-- CheckConstraints: listing_revisions (nội dung công khai mới)
ALTER TABLE "listing_revisions" ADD CONSTRAINT "listing_revisions_map_coordinates_range_chk"
    CHECK (("map_latitude" IS NULL OR "map_latitude" BETWEEN -90 AND 90)
           AND ("map_longitude" IS NULL OR "map_longitude" BETWEEN -180 AND 180));
ALTER TABLE "listing_revisions" ADD CONSTRAINT "listing_revisions_map_coordinates_pair_chk"
    CHECK (("map_latitude" IS NULL) = ("map_longitude" IS NULL));
ALTER TABLE "listing_revisions" ADD CONSTRAINT "listing_revisions_photo_urls_max_chk"
    CHECK ("photo_urls" IS NULL OR cardinality("photo_urls") <= 30);

CREATE INDEX "listings_advisor_id_idx" ON "listings"("advisor_id");

-- Supabase: không cho truy cập bảng mới qua Data API (PostgREST); bỏ qua nếu không có role anon/authenticated.
DO $$
DECLARE
    api_role text;
BEGIN
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
            EXECUTE format('REVOKE ALL ON TABLE "advisors" FROM %I', api_role);
        END IF;
    END LOOP;
END
$$;

-- RLS không kèm policy (giống các migration trước): chỉ owner hoặc role có BYPASSRLS truy cập được.
ALTER TABLE "advisors" ENABLE ROW LEVEL SECURITY;

COMMIT;
