#!/usr/bin/env bash
# Quay lại image của lần triển khai trước (không build lại, không đụng database).
# Migration đã áp dụng KHÔNG tự đảo ngược: xem ghi chú rollback ở đầu từng file migration.sql.
#   sudo infrastructure/scripts/rollback.sh [tag]
set -euo pipefail
REPO_DIR="${REPO_DIR:-/opt/asteria}"
COMPOSE_ENV="${COMPOSE_ENV:-/etc/asteria/compose.env}"
STATE_DIR="${STATE_DIR:-/var/lib/asteria}"
TAG="${1:-$(cat "$STATE_DIR/previous_tag" 2>/dev/null || true)}"
[ -n "$TAG" ] || { echo "Không có tag để quay lại." >&2; exit 1; }
docker image inspect "${IMAGE_PREFIX:-asteria}/api:$TAG" >/dev/null || { echo "Không còn image $TAG trên máy." >&2; exit 1; }
IMAGE_TAG="$TAG" docker compose -f "$REPO_DIR/infrastructure/docker/docker-compose.yml" --env-file "$COMPOSE_ENV" up -d api web edge cloudflared
echo "$TAG" > "$STATE_DIR/current_tag"
echo "Đã quay lại $TAG. Kiểm tra: curl -fsS http://127.0.0.1:8080/api/v1/health/ready"
