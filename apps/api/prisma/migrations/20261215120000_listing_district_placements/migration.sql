-- =============================================================================
-- Migration: listing_district_placements
-- Tin hiển thị trên 4 trang quận của website (Thảo Điền, Thủ Thiêm, Phú Mỹ Hưng, Quận 1): quận,
-- thứ tự, nhãn loại hình, cờ 3D tour và nổi bật. Mỗi dòng gắn 1-1 với một tin; tin có dòng ở đây
-- không nằm trong danh sách tin công khai của trang danh mục.
--
-- Phần 1 do `prisma migrate diff` sinh từ prisma/schema.prisma.
-- Phần 2 viết tay: check constraint, hạn chế Data API, RLS.
-- Không seed dữ liệu: tin của trang quận được nạp bằng script riêng (src/scripts/seed-website-districts.ts).
--
-- Không có DROP / TRUNCATE / DELETE; chỉ tạo bảng mới. Toàn bộ chạy trong một transaction.
-- =============================================================================

BEGIN;

-- CreateTable
CREATE TABLE "listing_district_placements" (
    "listing_id" UUID NOT NULL,
    "district_slug" VARCHAR(40) NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "type_label" VARCHAR(80) NOT NULL,
    "has_3d_tour" BOOLEAN NOT NULL DEFAULT false,
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "listing_district_placements_pkey" PRIMARY KEY ("listing_id")
);

-- CreateIndex
CREATE INDEX "listing_district_placements_district_order_idx" ON "listing_district_placements"("district_slug", "is_active", "sort_order");

-- AddForeignKey
ALTER TABLE "listing_district_placements" ADD CONSTRAINT "listing_district_placements_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- -----------------------------------------------------------------------------
-- Phần 2 (viết tay)
-- -----------------------------------------------------------------------------

ALTER TABLE "listing_district_placements" ADD CONSTRAINT "listing_district_placements_district_slug_format_chk"
    CHECK ("district_slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE "listing_district_placements" ADD CONSTRAINT "listing_district_placements_type_label_not_blank_chk"
    CHECK (length(btrim("type_label")) > 0);

-- Supabase: không cho truy cập bảng mới qua Data API (PostgREST); bỏ qua nếu không có role anon/authenticated.
DO $$
DECLARE
    api_role text;
BEGIN
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
            EXECUTE format('REVOKE ALL ON TABLE "listing_district_placements" FROM %I', api_role);
        END IF;
    END LOOP;
END
$$;

-- RLS không kèm policy (giống các migration trước): chỉ owner hoặc role có BYPASSRLS truy cập được.
ALTER TABLE "listing_district_placements" ENABLE ROW LEVEL SECURITY;

COMMIT;
