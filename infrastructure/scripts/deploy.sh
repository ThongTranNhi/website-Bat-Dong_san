#!/usr/bin/env bash
# Triển khai một commit lên VPS, image gắn tag theo commit; tự quay lại bản trước nếu healthcheck thất bại.
# KHÔNG chạy migration (bước riêng, cần phê duyệt). KHÔNG in biến môi trường.
#
#   sudo infrastructure/scripts/deploy.sh <git-ref>      # ví dụ: main hoặc một commit SHA đã được duyệt
#
# Yêu cầu: repo clone tại REPO_DIR, /etc/asteria/compose.env và /etc/asteria/api.env đã có (chmod 600).
set -euo pipefail

REF="${1:?Cần git ref, ví dụ: main}"
REPO_DIR="${REPO_DIR:-/opt/asteria}"
COMPOSE_ENV="${COMPOSE_ENV:-/etc/asteria/compose.env}"
STATE_DIR="${STATE_DIR:-/var/lib/asteria}"
COMPOSE=(docker compose -f "$REPO_DIR/infrastructure/docker/docker-compose.yml" --env-file "$COMPOSE_ENV")

mkdir -p "$STATE_DIR"
cd "$REPO_DIR"

git fetch --prune origin
git checkout --detach "$REF"
TAG="$(git rev-parse --short=12 HEAD)"
PREVIOUS="$(cat "$STATE_DIR/current_tag" 2>/dev/null || true)"
echo "Triển khai $TAG (bản trước: ${PREVIOUS:-không có})"

IMAGE_TAG="$TAG" "${COMPOSE[@]}" build --pull api web edge
IMAGE_TAG="$TAG" "${COMPOSE[@]}" up -d --remove-orphans api web edge cloudflared

healthy() {
  for _ in $(seq 1 30); do
    if curl -fsS http://127.0.0.1:8080/healthz >/dev/null && curl -fsS http://127.0.0.1:8080/api/v1/health/ready >/dev/null; then
      return 0
    fi
    sleep 5
  done
  return 1
}

if healthy; then
  echo "$TAG" > "$STATE_DIR/current_tag"
  [ -n "$PREVIOUS" ] && echo "$PREVIOUS" > "$STATE_DIR/previous_tag"
  echo "OK: $TAG đang chạy."
else
  echo "LỖI: healthcheck thất bại cho $TAG." >&2
  if [ -n "$PREVIOUS" ]; then
    echo "Quay lại $PREVIOUS…" >&2
    IMAGE_TAG="$PREVIOUS" "${COMPOSE[@]}" up -d api web edge cloudflared
  fi
  exit 1
fi
