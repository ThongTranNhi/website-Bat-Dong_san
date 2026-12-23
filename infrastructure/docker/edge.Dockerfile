# syntax=docker/dockerfile:1.7
# Cổng vào (Nginx, không chạy bằng root): phục vụ website tĩnh dist/ và Admin Dashboard (/admin/),
# chuyển /api/ tới API và các trang còn lại tới Next. Build từ gốc repo:
#   docker build -f infrastructure/docker/edge.Dockerfile -t asteria/edge .

ARG NODE_VERSION=22.14.0

FROM node:${NODE_VERSION}-bookworm-slim AS admin
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN corepack enable && corepack prepare pnpm@9.0.0 --activate
WORKDIR /repo
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/admin/package.json apps/admin/
COPY packages/api-client/package.json packages/api-client/
COPY packages/config/package.json packages/config/
COPY packages/contracts/package.json packages/contracts/
COPY packages/ui/package.json packages/ui/
COPY packages/utils/package.json packages/utils/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter "@realestate/admin..."
COPY packages packages
COPY apps/admin apps/admin
RUN pnpm --filter @realestate/admin build

FROM nginxinc/nginx-unprivileged:1.27-alpine AS runtime
COPY infrastructure/nginx/nginx.conf /etc/nginx/nginx.conf
COPY dist/ /usr/share/nginx/html/
COPY --from=admin /repo/apps/admin/dist/ /usr/share/nginx/html/admin/
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
