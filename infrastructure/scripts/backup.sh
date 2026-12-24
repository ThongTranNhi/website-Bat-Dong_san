#!/usr/bin/env bash
# Sao lưu logic schema public của Supabase (gói Free không có PITR) bằng pg_dump 17 trong container Docker tạm.
# Chạy trên máy của chủ dự án (cần Docker), trước mọi migration và định kỳ. Render Free không có shell / disk lâu dài.
# File .dump nằm NGOÀI repo (mặc định ~/asteria-backups), quyền 600, giữ RETENTION_DAYS ngày.
# KHÔNG commit hay tải bản sao lưu lên GitHub. Không in chuỗi kết nối.
#   infrastructure/scripts/backup.sh                # từ gốc repo; đọc DIRECT_URL trong apps/api/.env
set -euo pipefail
REPO_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
API_ENV="${API_ENV:-$REPO_ROOT/apps/api/.env}"
CA_FILE="${CA_FILE:-$REPO_ROOT/apps/api/certs/supabase-ca.crt}"
OUT_DIR="${OUT_DIR:-$HOME/asteria-backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
PG_IMAGE="${PG_IMAGE:-postgres:17-alpine}"

umask 077
mkdir -p "$OUT_DIR"
# DIRECT_URL (kết nối trực tiếp / Session pooler) đọc từ file env, không xuất ra màn hình.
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
