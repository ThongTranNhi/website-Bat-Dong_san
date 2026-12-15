-- =============================================================================
-- Migration: catalog_categories
-- Danh mục khớp website (dist/catalog-data.js): 22 danh mục, nhóm Bán / Cho thuê / Dự án.
--
-- Phần 1 do `prisma migrate diff` sinh từ prisma/schema.prisma (thêm cột group, description).
-- Phần 2 viết tay: seed 22 danh mục (slug, tên, mô tả, thứ tự giống hệt website, idempotent theo slug)
-- và ngừng hiển thị 4 danh mục mẫu của real_estate_core không có trên website.
--
-- Không có DROP / TRUNCATE / DELETE. Toàn bộ chạy trong một transaction.
-- =============================================================================

BEGIN;

-- CreateEnum
CREATE TYPE "category_group" AS ENUM ('SALE', 'RENT', 'PROJECT');

-- AlterTable
ALTER TABLE "categories" ADD COLUMN     "description" VARCHAR(500),
ADD COLUMN     "group" "category_group" NOT NULL DEFAULT 'SALE';

-- =============================================================================
-- Phần 2 — viết tay
-- =============================================================================

-- SeedData: 22 danh mục của website, cùng slug, tên, mô tả và thứ tự.
INSERT INTO "categories" ("slug", "name", "allowed_transaction_types", "group", "description", "sort_order", "is_active", "created_at", "updated_at") VALUES
    ('ban-can-ho-chung-cu', 'Bán căn hộ chung cư', ARRAY['SALE']::"transaction_type"[], 'SALE'::"category_group", 'Tuyển tập căn hộ cao cấp, căn hộ hạng sang view sông Sài Gòn và trung tâm thành phố với pháp lý sổ hồng minh bạch.', 10, true, now(), now()),
    ('ban-chung-cu-mini-can-ho-dich-vu', 'Bán chung cư mini, căn hộ dịch vụ', ARRAY['SALE']::"transaction_type"[], 'SALE'::"category_group", 'Tòa nhà căn hộ dịch vụ dòng tiền ổn định, tỷ lệ lấp đầy trên 95%, đầy đủ hệ thống PCCC và giấy phép kinh doanh.', 20, true, now(), now()),
    ('ban-nha-rieng', 'Bán nhà riêng', ARRAY['SALE']::"transaction_type"[], 'SALE'::"category_group", 'Nhà phố hẻm xe hơi an ninh, khu dân trí cao trung tâm TP.HCM, kết cấu 4–5 tầng hiện đại sẵn sàng dọn vào ở ngay.', 30, true, now(), now()),
    ('ban-nha-biet-thu-lien-ke', 'Bán nhà biệt thự, liền kề', ARRAY['SALE']::"transaction_type"[], 'SALE'::"category_group", 'Biệt thự đơn lập, song lập ven sông và dinh thự compound an ninh 24/7 tại các khu đô thị thượng lưu bậc nhất.', 40, true, now(), now()),
    ('ban-nha-mat-pho', 'Bán nhà mặt phố', ARRAY['SALE']::"transaction_type"[], 'SALE'::"category_group", 'Nhà mặt tiền các trục đường thương mại sầm uất Quận 1, Quận 3, Thảo Điền, giá trị khai thác cho thuê và tăng giá bền vững.', 50, true, now(), now()),
    ('ban-shophouse-nha-pho-thuong-mai', 'Bán shophouse, nhà phố thương mại', ARRAY['SALE']::"transaction_type"[], 'SALE'::"category_group", 'Shophouse khối đế và nhà phố thương mại tại các đại đô thị sầm uất, thuận tiện mở showroom, ngân hàng, F&B cao cấp.', 60, true, now(), now()),
    ('ban-dat-nen-du-an', 'Bán đất nền dự án', ARRAY['SALE']::"transaction_type"[], 'SALE'::"category_group", 'Quỹ đất nền biệt thự và nhà phố quy hoạch đồng bộ 1/500, hạ tầng điện âm hoàn chỉnh, sổ đỏ riêng từng nền.', 70, true, now(), now()),
    ('ban-dat', 'Bán đất', ARRAY['SALE']::"transaction_type"[], 'SALE'::"category_group", 'Quỹ đất thổ cư diện tích lớn, đất mặt tiền đường lớn phù hợp xây biệt thự vườn, tòa văn phòng hoặc đầu tư dài hạn.', 80, true, now(), now()),
    ('ban-trang-trai-khu-nghi-duong', 'Bán trang trại, khu nghỉ dưỡng', ARRAY['SALE']::"transaction_type"[], 'SALE'::"category_group", 'Bất động sản nghỉ dưỡng sinh thái, farmstay, dinh thự đồi thông và resort ven biển sở hữu không gian thiên nhiên biệt lập.', 90, true, now(), now()),
    ('ban-condotel', 'Bán condotel', ARRAY['SALE']::"transaction_type"[], 'SALE'::"category_group", 'Căn hộ khách sạn nghỉ dưỡng 5 sao vận hành bởi thương hiệu quốc tế tại các thủ phủ du lịch biển, cam kết lợi nhuận ổn định.', 100, true, now(), now()),
    ('ban-kho-nha-xuong', 'Bán kho, nhà xưởng', ARRAY['SALE']::"transaction_type"[], 'SALE'::"category_group", 'Kho bãi, nhà xưởng tiêu chuẩn công nghiệp cao, đường container 40ft ra vào 24/7, trạm biến áp riêng tại các KCN trọng điểm.', 110, true, now(), now()),
    ('ban-loai-bat-dong-san-khac', 'Bán loại bất động sản khác', ARRAY['SALE']::"transaction_type"[], 'SALE'::"category_group", 'Tòa nhà văn phòng nguyên căn, khách sạn boutique, mặt bằng kinh doanh độc bản dành cho các nhà đầu tư tổ chức và cá nhân.', 120, true, now(), now()),
    ('cho-thue-can-ho-chung-cu', 'Cho thuê căn hộ chung cư', ARRAY['RENT']::"transaction_type"[], 'RENT'::"category_group", 'Căn hộ hạng sang đầy đủ nội thất cao cấp sẵn sàng dọn vào ở ngay, phù hợp chuyên gia nước ngoài và gia đình thượng lưu.', 130, true, now(), now()),
    ('cho-thue-nha-rieng', 'Cho thuê nhà riêng', ARRAY['RENT']::"transaction_type"[], 'RENT'::"category_group", 'Nhà phố hẻm xe hơi yên tĩnh để ở, làm văn phòng đại diện hoặc studio sáng tạo tại các quận trung tâm.', 140, true, now(), now()),
    ('cho-thue-nha-biet-thu-lien-ke', 'Cho thuê nhà biệt thự, liền kề', ARRAY['RENT']::"transaction_type"[], 'RENT'::"category_group", 'Biệt thự sân vườn có hồ bơi riêng cho lãnh đạo cấp cao, chuyên gia đa quốc gia hoặc trụ sở công ty thượng lưu.', 150, true, now(), now()),
    ('cho-thue-nha-mat-pho', 'Cho thuê nhà mặt phố', ARRAY['RENT']::"transaction_type"[], 'RENT'::"category_group", 'Mặt bằng nhà phố vị trí đắc địa trung tâm cho thuê làm showroom, ngân hàng, phòng khám quốc tế và nhà hàng cao cấp.', 160, true, now(), now()),
    ('cho-thue-shophouse-nha-pho-thuong-mai', 'Cho thuê shophouse, nhà phố thương mại', ARRAY['RENT']::"transaction_type"[], 'RENT'::"category_group", 'Shophouse khối đế chung cư cao cấp và khu đô thị mới đón trọn lượng cư dân thu nhập cao.', 170, true, now(), now()),
    ('cho-thue-van-phong', 'Cho thuê văn phòng', ARRAY['RENT']::"transaction_type"[], 'RENT'::"category_group", 'Sàn văn phòng hạng A, B+ tiêu chuẩn quốc tế tại Quận 1, Thủ Thiêm và Phú Mỹ Hưng, linh hoạt diện tích từ 100m² đến nguyên sàn.', 180, true, now(), now()),
    ('du-an-f1', 'Dự án F1 mở bán', ARRAY['SALE']::"transaction_type"[], 'PROJECT'::"category_group", 'Giỏ hàng đợt 1 trực tiếp từ Chủ đầu tư uy tín với chính sách chiết khấu thanh toán sớm và hỗ trợ lãi suất 0% tốt nhất thị trường.', 190, true, now(), now()),
    ('can-ho-hang-sang', 'Căn hộ hạng sang', ARRAY['SALE']::"transaction_type"[], 'PROJECT'::"category_group", 'Bộ sưu tập bất động sản hàng hiệu (Branded Residences) và Penthouse kiệt tác kiến trúc dành riêng cho giới tinh hoa.', 200, true, now(), now()),
    ('biet-thu-compound', 'Biệt thự & Compound', ARRAY['SALE']::"transaction_type"[], 'PROJECT'::"category_group", 'Quần thể dinh thự khép kín biệt lập bên sông, sở hữu công viên nội khu rộng lớn, bến du thuyền và hệ thống bảo vệ đa lớp.', 210, true, now(), now()),
    ('gio-hang-doc-quyen', 'Giỏ hàng độc quyền', ARRAY['SALE']::"transaction_type"[], 'PROJECT'::"category_group", 'Quỹ căn ngoại giao ký gửi kín và các suất chuyển nhượng giá tốt hơn thị trường 8–15%, chỉ phân phối riêng qua Asteria Private.', 220, true, now(), now())
ON CONFLICT ("slug") DO NOTHING;

-- 4 danh mục mẫu của real_estate_core không có trên website: chỉ ngừng hiển thị (is_active = false),
-- không xóa để giữ khóa ngoại nếu đã có dữ liệu tham chiếu.
UPDATE "categories" SET "is_active" = false, "updated_at" = now()
WHERE "slug" IN ('nha-rieng', 'can-ho', 'dat-nen', 'biet-thu');

COMMIT;
