-- =============================================================================
-- Migration: listing_showcases
-- Bộ sưu tập tin do doanh nghiệp tuyển chọn (ví dụ "Độc quyền Asteria" trên trang chủ): thứ tự,
-- chữ hiển thị của cửa sổ chi tiết (giá, hướng, nội thất, phí, tiện ích...) và nội dung thẻ.
-- Mỗi dòng gắn 1-1 với một tin; tin có showcase không nằm trong danh sách tin công khai.
--
-- Phần 1 do `prisma migrate diff` sinh từ prisma/schema.prisma.
-- Phần 2 viết tay: check constraint, hạn chế Data API, RLS.
-- Không seed dữ liệu: tin của website được nạp bằng script riêng (src/scripts/seed-website-showcase.ts).
--
-- Không có DROP / TRUNCATE / DELETE; chỉ tạo bảng mới. Toàn bộ chạy trong một transaction.
-- =============================================================================

BEGIN;

-- CreateTable
CREATE TABLE "listing_showcases" (
    "listing_id" UUID NOT NULL,
    "collection" VARCHAR(40) NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "developer_name" VARCHAR(100) NOT NULL,
    "price_text" VARCHAR(40) NOT NULL,
    "price_per_sqm_text" VARCHAR(40) NOT NULL,
    "sales_status" VARCHAR(80) NOT NULL,
    "promo" VARCHAR(80) NOT NULL,
    "policy" VARCHAR(200) NOT NULL,
    "area_text" VARCHAR(80) NOT NULL,
    "rooms_text" VARCHAR(80) NOT NULL,
    "view_text" VARCHAR(120) NOT NULL,
    "door_text" VARCHAR(120) NOT NULL,
    "furnish_text" VARCHAR(150) NOT NULL,
    "floor_text" VARCHAR(150) NOT NULL,
    "fee_text" VARCHAR(150) NOT NULL,
    "amenities" VARCHAR(100)[] DEFAULT ARRAY[]::VARCHAR(100)[],
    "floorplan_url" VARCHAR(500),
    "card_image_url" VARCHAR(500) NOT NULL,
    "card_badges" JSONB NOT NULL DEFAULT '[]',
    "card_photo_count" SMALLINT,
    "card_specs" VARCHAR(80)[] DEFAULT ARRAY[]::VARCHAR(80)[],
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "listing_showcases_pkey" PRIMARY KEY ("listing_id")
);

-- CreateIndex
CREATE INDEX "listing_showcases_collection_order_idx" ON "listing_showcases"("collection", "is_active", "sort_order");

-- AddForeignKey
ALTER TABLE "listing_showcases" ADD CONSTRAINT "listing_showcases_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- -----------------------------------------------------------------------------
-- Phần 2 (viết tay)
-- -----------------------------------------------------------------------------

ALTER TABLE "listing_showcases" ADD CONSTRAINT "listing_showcases_collection_format_chk"
    CHECK ("collection" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE "listing_showcases" ADD CONSTRAINT "listing_showcases_texts_not_blank_chk"
    CHECK (length(btrim("developer_name")) > 0 AND length(btrim("price_text")) > 0);
ALTER TABLE "listing_showcases" ADD CONSTRAINT "listing_showcases_array_sizes_chk"
    CHECK (cardinality("amenities") <= 30 AND cardinality("card_specs") <= 6);
ALTER TABLE "listing_showcases" ADD CONSTRAINT "listing_showcases_card_badges_is_array_chk"
    CHECK (jsonb_typeof("card_badges") = 'array' AND jsonb_array_length("card_badges") <= 4);
ALTER TABLE "listing_showcases" ADD CONSTRAINT "listing_showcases_card_photo_count_non_negative_chk"
    CHECK ("card_photo_count" IS NULL OR "card_photo_count" >= 0);

-- Supabase: không cho truy cập bảng mới qua Data API (PostgREST); bỏ qua nếu không có role anon/authenticated.
DO $$
DECLARE
    api_role text;
BEGIN
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
            EXECUTE format('REVOKE ALL ON TABLE "listing_showcases" FROM %I', api_role);
        END IF;
    END LOOP;
END
$$;

-- RLS không kèm policy (giống các migration trước): chỉ owner hoặc role có BYPASSRLS truy cập được.
ALTER TABLE "listing_showcases" ENABLE ROW LEVEL SECURITY;

COMMIT;
