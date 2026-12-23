-- Business Demo (DEMO_MODE): đăng ký không OTP và xác minh email / CCCD minh họa.
-- Chỉ THÊM cột có thể NULL và thay một CHECK; không xóa / đổi kiểu cột, không đụng dữ liệu hiện có.
--
-- Rollback (chỉ khi chưa có tài khoản demo nào ACTIVE mà chưa xác minh thật, nếu không bước 2 sẽ lỗi):
--   ALTER TABLE "users" DROP CONSTRAINT "users_verified_when_active_chk";
--   ALTER TABLE "users" ADD CONSTRAINT "users_verified_when_active_chk"
--       CHECK ("status" <> 'ACTIVE' OR "email_verified_at" IS NOT NULL OR "phone_verified_at" IS NOT NULL);
--   ALTER TABLE "users" DROP COLUMN "demo_registered_at", DROP COLUMN "demo_email_verified_at",
--       DROP COLUMN "demo_identity_verified_at";

-- -----------------------------------------------------------------------------
-- Phần 1 (khớp prisma/schema.prisma)
-- -----------------------------------------------------------------------------
ALTER TABLE "users"
    ADD COLUMN "demo_registered_at" TIMESTAMPTZ(3),
    ADD COLUMN "demo_email_verified_at" TIMESTAMPTZ(3),
    ADD COLUMN "demo_identity_verified_at" TIMESTAMPTZ(3);

-- -----------------------------------------------------------------------------
-- Phần 2 (viết tay)
-- -----------------------------------------------------------------------------

-- ACTIVE khi đã xác minh email hoặc số điện thoại thật, HOẶC là tài khoản đăng ký trong chế độ Demo.
-- Tài khoản demo không được đánh dấu email / số đã xác minh: email_verified_at / phone_verified_at vẫn NULL.
ALTER TABLE "users" DROP CONSTRAINT "users_verified_when_active_chk";
ALTER TABLE "users" ADD CONSTRAINT "users_verified_when_active_chk"
    CHECK (
        "status" <> 'ACTIVE'
        OR "email_verified_at" IS NOT NULL
        OR "phone_verified_at" IS NOT NULL
        OR "demo_registered_at" IS NOT NULL
    );
