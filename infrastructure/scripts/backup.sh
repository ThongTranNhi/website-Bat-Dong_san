#!/usr/bin/env bash
# Sao lưu logic schema public của Supabase (gói Free không có PITR) bằng pg_dump trong container tạm.
# File .dump nằm NGOÀI repo (mặc định /var/backups/asteria), quyền 600, giữ RETENTION_DAYS ngày.
# KHÔNG commit hay tải bản sao lưu lên GitHub. Không in chuỗi kết nối.
#   sudo infrastructure/scripts/backup.sh           # chạy tay hoặc qua cron (ví dụ 02:30 hằng ngày)
set -euo pipefail
API_ENV="${API_ENV:-/etc/asteria/api.env}"
CA_FILE="${CA_FILE:-/etc/asteria/supabase-ca.crt}"
OUT_DIR="${OUT_DIR:-/var/backups/asteria}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
PG_IMAGE="${PG_IMAGE:-postgres:17-alpine}"

umask 077
mkdir -p "$OUT_DIR"
# DIRECT_URL (kết nối trực tiếp / Session pooler) đọc từ api.env, không xuất ra màn hình.
DIRECT_URL="$(grep -E '^DIRECT_URL=' "$API_ENV" | head -n1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//')"
[ -n "$DIRECT_URL" ] || { echo "Thiếu DIRECT_URL trong $API_ENV" >&2; exit 1; }
# Bỏ mọi tham số của chuỗi gốc (Prisma / pooler), dùng xác minh chứng chỉ đầy đủ với CA của Supabase.
PGURL="${DIRECT_URL%%\?*}?sslmode=verify-full&sslrootcert=/ca.crt"

FILE="$OUT_DIR/asteria-$(date -u +%Y%m%dT%H%M%SZ).dump"
docker run --rm -e PGURL="$PGURL" -v "$CA_FILE:/ca.crt:ro" -v "$OUT_DIR:/out" "$PG_IMAGE" \
  sh -c 'pg_dump "$PGURL" --schema=public --format=custom --no-owner --no-privileges --file="/out/$(basename "$0")"' "$FILE"
chmod 600 "$FILE"
sha256sum "$FILE" > "$FILE.sha256"
find "$OUT_DIR" -name 'asteria-*.dump*' -mtime +"$RETENTION_DAYS" -delete
echo "Đã sao lưu: $FILE ($(du -h "$FILE" | cut -f1))"
