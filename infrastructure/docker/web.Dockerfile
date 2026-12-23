# syntax=docker/dockerfile:1.7
# Next.js (đăng nhập, tài khoản thành viên, trang pháp lý, 404). Build từ gốc repo:
#   docker build -f infrastructure/docker/web.Dockerfile -t asteria/web .
# Chỉ biến NEXT_PUBLIC_* được nhúng vào trình duyệt; không truyền secret vào build-arg.

ARG NODE_VERSION=22.14.0

FROM node:${NODE_VERSION}-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true NEXT_TELEMETRY_DISABLED=1
RUN corepack enable && corepack prepare pnpm@9.0.0 --activate
WORKDIR /repo

FROM base AS deps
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
    pnpm install --frozen-lockfile --filter "@realestate/web..."

FROM deps AS build
ARG NEXT_PUBLIC_SMS_ENABLED=false
# Nginx chuyển /api/ thẳng tới API; rewrite của Next chỉ dùng khi gọi Next trực tiếp trong mạng nội bộ.
ARG API_ORIGIN=http://api:4000
ENV NEXT_PUBLIC_SMS_ENABLED=$NEXT_PUBLIC_SMS_ENABLED API_ORIGIN=$API_ORIGIN NEXT_OUTPUT=standalone
COPY packages packages
COPY apps/web apps/web
RUN pnpm --filter @realestate/web build

FROM node:${NODE_VERSION}-bookworm-slim AS runtime
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /repo/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/dang-nhap').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/web/server.js"]
