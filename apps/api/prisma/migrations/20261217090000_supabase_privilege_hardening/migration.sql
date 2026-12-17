-- =============================================================================
-- Migration: supabase_privilege_hardening
-- Vá quyền truy cập Supabase Data API (PostgREST) trên schema public.
--
-- Hiện trạng trước khi vá (kiểm tra 2026-12-17):
-- - Quyền mặc định của role postgres trong schema public cấp toàn quyền cho anon, authenticated,
--   service_role trên mọi bảng / sequence / function MỚI. Vì vậy bảng _prisma_migrations (do Prisma
--   tạo, không qua migration) có toàn quyền cho anon/authenticated và chưa bật RLS.
-- - service_role (SUPABASE_SECRET_KEY) có toàn quyền trên 24 bảng nghiệp vụ. Backend không dùng
--   Data API: dữ liệu đi qua kết nối Postgres trực tiếp, secret key chỉ dùng cho Storage.
--
-- Sau migration:
-- - anon, authenticated, service_role không còn quyền gì trên bảng, sequence, function của public.
-- - Bảng / sequence / function tạo sau này bởi postgres không tự cấp quyền cho các role đó.
-- - _prisma_migrations bật RLS (không policy: chỉ owner / role BYPASSRLS như postgres đọc ghi được).
--
-- Không đổi dữ liệu, không đổi cấu trúc bảng; Prisma (role postgres, owner) vẫn hoạt động.
-- Chạy được trên PostgreSQL thường (không có role Supabase): các lệnh liên quan role được bỏ qua.
-- =============================================================================

BEGIN;

ALTER TABLE "_prisma_migrations" ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
    api_role text;
BEGIN
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
            EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I', api_role);
            EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', api_role);
            EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM %I', api_role);
            -- Chỉ đổi được quyền mặc định của role đang chạy migration (postgres trên Supabase).
            EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM %I', api_role);
            EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I', api_role);
            EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM %I', api_role);
        END IF;
    END LOOP;
END
$$;

COMMIT;
