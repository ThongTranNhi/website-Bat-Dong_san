# syntax=docker/dockerfile:1.7
# API NestJS + Prisma. Build từ gốc repo:
#   docker build -f infrastructure/docker/api.Dockerfile -t asteria/api .
# Image KHÔNG chứa .env, chứng chỉ hay khóa: cấu hình được truyền lúc chạy (env_file + mount chứng chỉ CA chỉ đọc).
# Migration KHÔNG chạy khi container khởi động; chạy riêng bằng target "migrate" sau khi chủ dự án phê duyệt.

ARG NODE_VERSION=22.14.0

FROM node:${NODE_VERSION}-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN corepack enable && corepack prepare pnpm@9.0.0 --activate
WORKDIR /repo

# ---- Cài dependency (tận dụng cache: chỉ phụ thuộc lockfile và package.json)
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
    pnpm install --frozen-lockfile --filter "@real-estate/api..."

# ---- Build (prisma generate + nest build)
FROM deps AS build
# tsconfig của API kế thừa packages/config/tsconfig.base.json
COPY packages/config packages/config
COPY apps/api apps/api
RUN pnpm --filter @real-estate/api build \
 && pnpm --filter @real-estate/api deploy --prod /out \
 && rm -rf /out/dist /out/src /out/test /out/tsconfig.build.tsbuildinfo \
 && cp -r apps/api/dist /out/dist

# ---- Chạy migration (một lần, thủ công, sau phê duyệt): có Prisma CLI và thư mục prisma/
FROM build AS migrate
WORKDIR /repo/apps/api
USER node
CMD ["pnpm", "exec", "prisma", "migrate", "deploy"]

# ---- Runtime: chỉ dependency production + mã đã build, chạy bằng user "node" (không phải root)
FROM node:${NODE_VERSION}-bookworm-slim AS runtime
ENV NODE_ENV=production API_PORT=4000
WORKDIR /app
COPY --from=build --chown=node:node /out /app
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.API_PORT||4000)+'/api/v1/health/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/main.js"]
