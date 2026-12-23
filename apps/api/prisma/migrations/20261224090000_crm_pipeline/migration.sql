-- =============================================================================
-- Migration: crm_pipeline (Business Demo)
-- Phân công Lead cho Sales, lịch sử chăm sóc, lịch hẹn xem nhà, ghi nhận giao dịch.
-- Chỉ THÊM: kiểu enum mới, giá trị enum MANUAL, cột NULL được trên "leads", 3 bảng mới, permission mới.
-- Không xóa / đổi kiểu cột, không đổi dữ liệu hiện có.
--
-- Rollback (chạy tay, chỉ khi chưa có dữ liệu CRM cần giữ):
--   DELETE FROM "role_permissions" WHERE "permission_id" IN (SELECT "id" FROM "permissions"
--       WHERE "code" IN ('crm.leads.manage', 'crm.leads.work', 'crm.reports.read'));
--   DELETE FROM "role_permissions" rp USING "roles" r, "permissions" p
--       WHERE rp."role_id" = r."id" AND rp."permission_id" = p."id" AND r."code" = 'TEAM_LEAD' AND p."code" = 'crm.leads.read';
--   DELETE FROM "permissions" WHERE "code" IN ('crm.leads.manage', 'crm.leads.work', 'crm.reports.read');
--   DROP TABLE "deals", "appointments", "lead_activities";
--   DROP TYPE "deal_status", "appointment_status", "lead_activity_type";
--   ALTER TABLE "leads" DROP COLUMN "assignee_id", DROP COLUMN "assigned_at", DROP COLUMN "first_contacted_at",
--       DROP COLUMN "closed_at", DROP COLUMN "lost_reason", DROP COLUMN "last_activity_at";
--   Giá trị enum 'MANUAL' của lead_source không xóa được bằng ALTER TYPE; để lại vô hại nếu không có lead MANUAL
--   (nếu có: chuyển source của các lead đó trước, rồi tạo lại kiểu enum).
--   Sau đó: DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261224090000_crm_pipeline';
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Phần 1 (sinh bởi prisma migrate diff, khớp prisma/schema.prisma)
-- -----------------------------------------------------------------------------
-- CreateEnum
CREATE TYPE "lead_activity_type" AS ENUM ('NOTE', 'CALL', 'STATUS_CHANGE', 'ASSIGNMENT', 'APPOINTMENT', 'DEAL');

-- CreateEnum
CREATE TYPE "appointment_status" AS ENUM ('SCHEDULED', 'COMPLETED', 'CANCELLED', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "deal_status" AS ENUM ('DEPOSITED', 'CONTRACT_SIGNED', 'COMPLETED', 'CANCELLED');

-- AlterEnum
ALTER TYPE "lead_source" ADD VALUE 'MANUAL';

-- AlterTable
ALTER TABLE "leads" ADD COLUMN     "assigned_at" TIMESTAMPTZ(3),
ADD COLUMN     "assignee_id" UUID,
ADD COLUMN     "closed_at" TIMESTAMPTZ(3),
ADD COLUMN     "first_contacted_at" TIMESTAMPTZ(3),
ADD COLUMN     "last_activity_at" TIMESTAMPTZ(3),
ADD COLUMN     "lost_reason" VARCHAR(255);

-- CreateTable
CREATE TABLE "lead_activities" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "lead_id" UUID NOT NULL,
    "actor_id" UUID,
    "type" "lead_activity_type" NOT NULL,
    "body" VARCHAR(2000),
    "from_status" "lead_status",
    "to_status" "lead_status",
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lead_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "lead_id" UUID NOT NULL,
    "listing_id" UUID,
    "staff_id" UUID NOT NULL,
    "scheduled_at" TIMESTAMPTZ(3) NOT NULL,
    "duration_minutes" SMALLINT NOT NULL DEFAULT 60,
    "location" VARCHAR(255) NOT NULL,
    "status" "appointment_status" NOT NULL DEFAULT 'SCHEDULED',
    "note" VARCHAR(1000),
    "outcome" VARCHAR(1000),
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "appointments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deals" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "lead_id" UUID NOT NULL,
    "listing_id" UUID,
    "transaction_type" "transaction_type" NOT NULL,
    "status" "deal_status" NOT NULL DEFAULT 'DEPOSITED',
    "agreed_price" BIGINT NOT NULL,
    "deposit_amount" BIGINT,
    "commission_amount" BIGINT,
    "staff_id" UUID NOT NULL,
    "note" VARCHAR(1000),
    "closed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "lead_activities_lead_id_created_at_idx" ON "lead_activities"("lead_id", "created_at");

-- CreateIndex
CREATE INDEX "lead_activities_actor_id_created_at_idx" ON "lead_activities"("actor_id", "created_at");

-- CreateIndex
CREATE INDEX "appointments_staff_id_scheduled_at_idx" ON "appointments"("staff_id", "scheduled_at");

-- CreateIndex
CREATE INDEX "appointments_scheduled_at_idx" ON "appointments"("scheduled_at");

-- CreateIndex
CREATE INDEX "appointments_lead_id_idx" ON "appointments"("lead_id");

-- CreateIndex
CREATE INDEX "appointments_listing_id_idx" ON "appointments"("listing_id");

-- CreateIndex
CREATE INDEX "deals_lead_id_idx" ON "deals"("lead_id");

-- CreateIndex
CREATE INDEX "deals_staff_id_status_idx" ON "deals"("staff_id", "status");

-- CreateIndex
CREATE INDEX "deals_status_created_at_idx" ON "deals"("status", "created_at");

-- CreateIndex
CREATE INDEX "deals_listing_id_idx" ON "deals"("listing_id");

-- CreateIndex
CREATE INDEX "leads_assignee_id_status_idx" ON "leads"("assignee_id", "status");

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_activities" ADD CONSTRAINT "lead_activities_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_activities" ADD CONSTRAINT "lead_activities_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- -----------------------------------------------------------------------------
-- Phần 2 (viết tay): ràng buộc, quyền, RLS
-- -----------------------------------------------------------------------------

ALTER TABLE "lead_activities" ADD CONSTRAINT "lead_activities_status_change_chk"
    CHECK ("type" <> 'STATUS_CHANGE' OR "to_status" IS NOT NULL);
ALTER TABLE "lead_activities" ADD CONSTRAINT "lead_activities_content_chk"
    CHECK ("type" = 'STATUS_CHANGE' OR "body" IS NOT NULL);

ALTER TABLE "appointments" ADD CONSTRAINT "appointments_duration_chk"
    CHECK ("duration_minutes" BETWEEN 15 AND 480);
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_location_chk"
    CHECK (length(btrim("location")) > 0);

ALTER TABLE "deals" ADD CONSTRAINT "deals_amounts_chk"
    CHECK ("agreed_price" > 0
        AND ("deposit_amount" IS NULL OR ("deposit_amount" >= 0 AND "deposit_amount" <= "agreed_price"))
        AND ("commission_amount" IS NULL OR ("commission_amount" >= 0 AND "commission_amount" <= "agreed_price")));
ALTER TABLE "deals" ADD CONSTRAINT "deals_closed_chk"
    CHECK ("status" NOT IN ('COMPLETED', 'CANCELLED') OR "closed_at" IS NOT NULL);

ALTER TABLE "leads" ADD CONSTRAINT "leads_assignment_chk"
    CHECK ("assignee_id" IS NULL OR "assigned_at" IS NOT NULL);

-- Permission. crm.leads.read (đã có) = xem MỌI Lead; crm.leads.work = chăm sóc Lead được giao (Sales chỉ thấy Lead của mình).
INSERT INTO "permissions" ("code", "name", "description", "created_at", "updated_at") VALUES
    ('crm.leads.work',   'Chăm sóc Lead được phân công', 'Ghi chú, đổi trạng thái, đặt lịch hẹn, ghi nhận giao dịch cho Lead của mình.', now(), now()),
    ('crm.leads.manage', 'Quản lý và phân công Lead',    'Tạo Lead thủ công, phân công / thu hồi Lead, thao tác trên mọi Lead.', now(), now()),
    ('crm.reports.read', 'Xem thống kê CRM',             'Hiệu quả xử lý Lead theo nhân viên, tỷ lệ chuyển đổi.', now(), now())
ON CONFLICT ("code") DO NOTHING;

-- Ánh xạ vai trò nghiệp vụ: Admin = ADMIN / SUPER_ADMIN; Sales Manager = TEAM_LEAD; Sales = EMPLOYEE.
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
JOIN "permissions" p ON
    (r."code" IN ('ADMIN', 'SUPER_ADMIN') AND p."code" IN ('crm.leads.work', 'crm.leads.manage', 'crm.reports.read'))
    OR (r."code" = 'TEAM_LEAD' AND p."code" IN ('crm.leads.read', 'crm.leads.work', 'crm.leads.manage', 'crm.reports.read'))
    OR (r."code" = 'EMPLOYEE' AND p."code" = 'crm.leads.work')
ON CONFLICT DO NOTHING;

-- Supabase: không cho truy cập bảng mới qua Data API (PostgREST). Quyền mặc định đã bị thu hồi ở
-- migration supabase_privilege_hardening; lệnh dưới đây là lớp bảo vệ thứ hai. Bỏ qua nếu không có các role này.
DO $$
DECLARE
    api_role text;
BEGIN
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
            EXECUTE format('REVOKE ALL ON TABLE "lead_activities", "appointments", "deals" FROM %I', api_role);
        END IF;
    END LOOP;
END
$$;

-- RLS không policy: chỉ owner / role BYPASSRLS (backend) đọc ghi được.
ALTER TABLE "lead_activities" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "appointments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "deals" ENABLE ROW LEVEL SECURITY;
