-- =============================================================================
-- Migration: projects
-- Dự án hiển thị trên trang chủ: thẻ "Dự án F1" và cửa sổ chi tiết dự án (chủ đầu tư, giá từ,
-- chính sách, tiện ích, hướng, nội thất, phí quản lý, ảnh, mặt bằng, chuyên viên phụ trách).
--
-- Phần 1 do `prisma migrate diff` sinh từ prisma/schema.prisma.
-- Phần 2 viết tay: check constraint, hạn chế Data API, RLS.
-- Không seed dữ liệu: dự án của website được nạp bằng script riêng (src/scripts/seed-website-projects.ts).
--
-- Không có DROP / TRUNCATE / DELETE; chỉ tạo bảng mới. Toàn bộ chạy trong một transaction.
-- =============================================================================

BEGIN;

-- CreateTable
CREATE TABLE "projects" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(80) NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "developer_name" VARCHAR(100) NOT NULL,
    "address" VARCHAR(150) NOT NULL,
    "exact_address" VARCHAR(255) NOT NULL,
    "map_query" VARCHAR(255) NOT NULL,
    "price_text" VARCHAR(40) NOT NULL,
    "price_from_amount" BIGINT NOT NULL,
    "price_per_sqm_text" VARCHAR(40) NOT NULL,
    "sales_status" VARCHAR(80) NOT NULL,
    "promo" VARCHAR(80) NOT NULL,
    "policy" VARCHAR(200) NOT NULL,
    "area_text" VARCHAR(80) NOT NULL,
    "rooms_text" VARCHAR(80) NOT NULL,
    "view_text" VARCHAR(120) NOT NULL,
    "door_text" VARCHAR(120) NOT NULL,
    "legal_text" VARCHAR(150) NOT NULL,
    "furnish_text" VARCHAR(150) NOT NULL,
    "floor_text" VARCHAR(150) NOT NULL,
    "fee_text" VARCHAR(150) NOT NULL,
    "description_paragraphs" VARCHAR(1000)[],
    "amenities" VARCHAR(100)[],
    "advisor_id" UUID,
    "floorplan_url" VARCHAR(500),
    "photo_urls" VARCHAR(500)[] DEFAULT ARRAY[]::VARCHAR(500)[],
    "card_image_url" VARCHAR(500),
    "card_badges" JSONB NOT NULL DEFAULT '[]',
    "card_photo_count" SMALLINT,
    "card_specs" VARCHAR(80)[] DEFAULT ARRAY[]::VARCHAR(80)[],
    "homepage_order" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "projects_slug_key" ON "projects"("slug");

-- CreateIndex
CREATE INDEX "projects_advisor_id_idx" ON "projects"("advisor_id");

-- CreateIndex
CREATE INDEX "projects_active_homepage_order_idx" ON "projects"("is_active", "homepage_order");

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_advisor_id_fkey" FOREIGN KEY ("advisor_id") REFERENCES "advisors"("id") ON DELETE SET NULL ON UPDATE CASCADE;



-- =============================================================================
-- Phần 2 — viết tay
-- =============================================================================

ALTER TABLE "projects" ADD CONSTRAINT "projects_slug_format_chk"
    CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE "projects" ADD CONSTRAINT "projects_title_not_blank_chk"
    CHECK (length(btrim("title")) > 0 AND length(btrim("developer_name")) > 0);
ALTER TABLE "projects" ADD CONSTRAINT "projects_price_from_non_negative_chk"
    CHECK ("price_from_amount" >= 0);
ALTER TABLE "projects" ADD CONSTRAINT "projects_array_sizes_chk"
    CHECK (cardinality("photo_urls") <= 30
           AND cardinality("amenities") <= 30
           AND cardinality("description_paragraphs") <= 20
           AND cardinality("card_specs") <= 6);
ALTER TABLE "projects" ADD CONSTRAINT "projects_card_badges_is_array_chk"
    CHECK (jsonb_typeof("card_badges") = 'array' AND jsonb_array_length("card_badges") <= 4);
ALTER TABLE "projects" ADD CONSTRAINT "projects_card_photo_count_non_negative_chk"
    CHECK ("card_photo_count" IS NULL OR "card_photo_count" >= 0);

-- Supabase: không cho truy cập bảng mới qua Data API (PostgREST); bỏ qua nếu không có role anon/authenticated.
DO $$
DECLARE
    api_role text;
BEGIN
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
            EXECUTE format('REVOKE ALL ON TABLE "projects" FROM %I', api_role);
        END IF;
    END LOOP;
END
$$;

-- RLS không kèm policy (giống các migration trước): chỉ owner hoặc role có BYPASSRLS truy cập được.
ALTER TABLE "projects" ENABLE ROW LEVEL SECURITY;

COMMIT;
