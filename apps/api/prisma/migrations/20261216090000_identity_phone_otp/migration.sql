-- =============================================================================
-- Migration: identity_phone_otp
-- Đăng ký / đăng nhập bằng số điện thoại và mã OTP qua SMS:
-- - users: thêm phone, normalized_phone (duy nhất), phone_verified_at, failed_login_count, locked_until;
--   email và normalized_email không còn bắt buộc (tài khoản phải có ít nhất email hoặc số điện thoại).
-- - profiles: thêm deletion_requested_at (yêu cầu xóa tài khoản).
-- - Bảng mới otp_challenges: chỉ lưu HMAC của mã OTP.
--
-- Phần 1 do `prisma migrate diff` sinh từ prisma/schema.prisma.
-- Phần 2 viết tay: check constraint, hạn chế Data API, RLS.
--
-- Không có DROP TABLE / TRUNCATE / DELETE. Dữ liệu cũ giữ nguyên: mọi user hiện có đều có email nên
-- thỏa các ràng buộc mới. Toàn bộ chạy trong một transaction.
-- =============================================================================

BEGIN;
-- CreateEnum
CREATE TYPE "otp_purpose" AS ENUM ('REGISTER', 'LOGIN', 'RESET_PASSWORD', 'CHANGE_PHONE');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "failed_login_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "locked_until" TIMESTAMPTZ(3),
ADD COLUMN     "normalized_phone" VARCHAR(16),
ADD COLUMN     "phone" VARCHAR(20),
ADD COLUMN     "phone_verified_at" TIMESTAMPTZ(3),
ALTER COLUMN "email" DROP NOT NULL,
ALTER COLUMN "normalized_email" DROP NOT NULL;

-- AlterTable
ALTER TABLE "profiles" ADD COLUMN     "deletion_requested_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "otp_challenges" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "purpose" "otp_purpose" NOT NULL,
    "phone" VARCHAR(16) NOT NULL,
    "user_id" UUID,
    "code_hash" CHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "consumed_at" TIMESTAMPTZ(3),
    "invalidated_at" TIMESTAMPTZ(3),
    "ip_address" VARCHAR(45),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "otp_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "otp_challenges_phone_created_at_idx" ON "otp_challenges"("phone", "created_at");

-- CreateIndex
CREATE INDEX "otp_challenges_user_id_idx" ON "otp_challenges"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_normalized_phone_key" ON "users"("normalized_phone");

-- AddForeignKey
ALTER TABLE "otp_challenges" ADD CONSTRAINT "otp_challenges_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;



-- -----------------------------------------------------------------------------
-- Phần 2 (viết tay)
-- -----------------------------------------------------------------------------

-- Tài khoản phải có ít nhất một định danh; email và bản chuẩn hóa luôn đi cùng nhau.
ALTER TABLE "users" ADD CONSTRAINT "users_has_identifier_chk"
    CHECK ("normalized_email" IS NOT NULL OR "normalized_phone" IS NOT NULL);
ALTER TABLE "users" ADD CONSTRAINT "users_email_pair_chk"
    CHECK (("email" IS NULL) = ("normalized_email" IS NULL));
ALTER TABLE "users" ADD CONSTRAINT "users_phone_pair_chk"
    CHECK (("phone" IS NULL) = ("normalized_phone" IS NULL));
ALTER TABLE "users" ADD CONSTRAINT "users_normalized_phone_format_chk"
    CHECK ("normalized_phone" ~ '^\+84[35789][0-9]{8}$');
ALTER TABLE "users" ADD CONSTRAINT "users_failed_login_count_non_negative_chk"
    CHECK ("failed_login_count" >= 0);

-- ACTIVE khi đã xác minh email hoặc số điện thoại (trước đây chỉ email).
ALTER TABLE "users" DROP CONSTRAINT "users_email_verified_when_active_chk";
ALTER TABLE "users" ADD CONSTRAINT "users_verified_when_active_chk"
    CHECK ("status" <> 'ACTIVE' OR "email_verified_at" IS NOT NULL OR "phone_verified_at" IS NOT NULL);

ALTER TABLE "otp_challenges" ADD CONSTRAINT "otp_challenges_phone_format_chk"
    CHECK ("phone" ~ '^\+84[35789][0-9]{8}$');
ALTER TABLE "otp_challenges" ADD CONSTRAINT "otp_challenges_code_hash_format_chk"
    CHECK ("code_hash" ~ '^[0-9a-f]{64}$');
ALTER TABLE "otp_challenges" ADD CONSTRAINT "otp_challenges_expires_after_created_chk"
    CHECK ("expires_at" > "created_at");
ALTER TABLE "otp_challenges" ADD CONSTRAINT "otp_challenges_attempts_non_negative_chk"
    CHECK ("attempts" >= 0);

-- Supabase: không cho truy cập bảng mới qua Data API (PostgREST); bỏ qua nếu không có role anon/authenticated.
DO $$
DECLARE
    api_role text;
BEGIN
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
            EXECUTE format('REVOKE ALL ON TABLE "otp_challenges" FROM %I', api_role);
        END IF;
    END LOOP;
END
$$;

-- RLS không kèm policy (giống các migration trước): chỉ owner hoặc role có BYPASSRLS truy cập được.
ALTER TABLE "otp_challenges" ENABLE ROW LEVEL SECURITY;

COMMIT;
