-- Identity: OTP qua email (Resend) cho đăng ký, đăng nhập, khôi phục mật khẩu và xác minh email.
-- Chỉ THÊM cấu trúc; không xóa hay sửa dữ liệu hiện có, không đổi trạng thái tài khoản cũ.
-- - otp_challenges: mỗi mã gửi tới đúng một đích, số điện thoại (cột phone, như trước) HOẶC email (cột mới).
-- - otp_purpose: thêm VERIFY_EMAIL (tài khoản cũ xác minh email trong trang hồ sơ).
-- - email_deliveries: đếm email đã gửi để giữ trong hạn mức nhà cung cấp (không lưu địa chỉ người nhận).

ALTER TYPE "otp_purpose" ADD VALUE IF NOT EXISTS 'VERIFY_EMAIL';

ALTER TABLE "otp_challenges" ADD COLUMN "email" VARCHAR(254);
ALTER TABLE "otp_challenges" ALTER COLUMN "phone" DROP NOT NULL;

-- Đúng một đích nhận mã. Hàng cũ đều có phone nên thỏa ràng buộc.
ALTER TABLE "otp_challenges" ADD CONSTRAINT "otp_challenges_destination_chk"
    CHECK (("phone" IS NULL) <> ("email" IS NULL));
-- Email đã chuẩn hóa (chữ thường, không khoảng trắng hai đầu) do code đưa vào.
ALTER TABLE "otp_challenges" ADD CONSTRAINT "otp_challenges_email_normalized_chk"
    CHECK ("email" IS NULL OR ("email" = lower(btrim("email")) AND position('@' IN "email") > 1));

CREATE INDEX "otp_challenges_email_created_at_idx" ON "otp_challenges"("email", "created_at");
-- Giới hạn số mã theo IP (chống spam email / SMS).
CREATE INDEX "otp_challenges_ip_address_created_at_idx" ON "otp_challenges"("ip_address", "created_at");

CREATE TYPE "email_delivery_status" AS ENUM ('SENT', 'FAILED', 'SKIPPED_QUOTA');

CREATE TABLE "email_deliveries" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    -- Loại email (OTP_REGISTER, PASSWORD_CHANGED, ...); không lưu người nhận hay nội dung.
    "type" VARCHAR(40) NOT NULL,
    "status" "email_delivery_status" NOT NULL,
    "provider_message_id" VARCHAR(100),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_deliveries_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "email_deliveries_status_created_at_idx" ON "email_deliveries"("status", "created_at");

ALTER TABLE "email_deliveries" ADD CONSTRAINT "email_deliveries_type_format_chk"
    CHECK ("type" ~ '^[A-Z][A-Z_]{1,39}$');

-- Supabase: bảng mới cũng bật RLS và không cấp quyền cho các role của Data API.
ALTER TABLE "email_deliveries" ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
    api_role text;
BEGIN
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
            EXECUTE format('REVOKE ALL ON TABLE "email_deliveries" FROM %I', api_role);
        END IF;
    END LOOP;
END
$$;
