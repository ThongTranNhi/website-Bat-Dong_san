#!/usr/bin/env bash
# Khôi phục một bản sao lưu vào database ĐÍCH do người vận hành chỉ định (khuyến nghị: database / project thử nghiệm
# trước, kiểm tra xong mới tính tới production). Không bao giờ tự chạy; cần xác nhận bằng biến môi trường.
#
#   RESTORE_TARGET_URL='postgresql://…' RESTORE_CONFIRM=yes-restore \
#     infrastructure/scripts/restore.sh ~/asteria-backups/asteria-YYYYMMDDTHHMMSSZ.dump
#
# --clean --if-exists: xóa đối tượng trùng tên trong schema public của database đích rồi tạo lại. Thao tác phá hủy dữ liệu
# đích: chủ dự án phải phê duyệt khi đích là production.
set -euo pipefail
FILE="${1:?Cần đường dẫn file .dump}"
: "${RESTORE_TARGET_URL:?Cần RESTORE_TARGET_URL (database đích)}"
[ "${RESTORE_CONFIRM:-}" = "yes-restore" ] || { echo "Đặt RESTORE_CONFIRM=yes-restore để xác nhận." >&2; exit 1; }
REPO_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
CA_FILE="${CA_FILE:-$REPO_ROOT/apps/api/certs/supabase-ca.crt}"
PG_IMAGE="${PG_IMAGE:-postgres:17-alpine}"

if [ -f "$FILE.sha256" ]; then sha256sum -c "$FILE.sha256"; fi
DIR="$(cd "$(dirname "$FILE")" && pwd)"
docker run --rm -e PGURL="$RESTORE_TARGET_URL" -v "$CA_FILE:/ca.crt:ro" -v "$DIR:/in:ro" "$PG_IMAGE" \
  sh -c 'pg_restore --dbname="$PGURL" --schema=public --clean --if-exists --no-owner --no-privileges --single-transaction "/in/$(basename "$0")"' "$FILE"
echo "Đã khôi phục $FILE. Kiểm tra: số hàng các bảng chính, /api/v1/health/ready, đăng nhập Admin."
