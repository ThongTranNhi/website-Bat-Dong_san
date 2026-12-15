<div align="center">

<img src="docs/assets/banner.svg" alt="Real Estate Platform — Enterprise Real Estate Marketplace &amp; Brokerage Management System" width="100%">

# REAL ESTATE PLATFORM

**Enterprise Real Estate Marketplace & Brokerage Management System**

Nền tảng quản lý, đăng tin và môi giới bất động sản: thành viên đăng bán tài sản, doanh nghiệp kiểm duyệt nội dung<br>
và quản lý tập trung toàn bộ quy trình tư vấn, chăm sóc khách hàng.

[![Status](https://img.shields.io/badge/status-in%20development-c5a880?style=flat-square&labelColor=0f172a)](#04-project-development-status)
[![License](https://img.shields.io/badge/license-proprietary-c5a880?style=flat-square&labelColor=0f172a)](LICENSE)
[![Architecture](https://img.shields.io/badge/architecture-modular%20monolith-c5a880?style=flat-square&labelColor=0f172a)](#06-system-architecture)
[![Docs](https://img.shields.io/badge/docs-9%20diagrams-c5a880?style=flat-square&labelColor=0f172a)](docs/architecture/)

[![NestJS](https://img.shields.io/badge/NestJS-12-e0234e?style=flat-square&labelColor=0f172a&logo=nestjs&logoColor=white)](apps/api/package.json)
[![Prisma](https://img.shields.io/badge/Prisma-7.10-5a67d8?style=flat-square&labelColor=0f172a&logo=prisma&logoColor=white)](apps/api/package.json)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Supabase-336791?style=flat-square&labelColor=0f172a&logo=postgresql&logoColor=white)](apps/api/prisma/schema.prisma)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178c6?style=flat-square&labelColor=0f172a&logo=typescript&logoColor=white)](apps/api/package.json)
[![pnpm](https://img.shields.io/badge/pnpm-9-f69220?style=flat-square&labelColor=0f172a&logo=pnpm&logoColor=white)](package.json)
[![Turborepo](https://img.shields.io/badge/Turborepo-2-ef4444?style=flat-square&labelColor=0f172a&logo=turborepo&logoColor=white)](turbo.json)
[![Vitest](https://img.shields.io/badge/Vitest-4-6e9f18?style=flat-square&labelColor=0f172a&logo=vitest&logoColor=white)](apps/api/package.json)

[Tổng quan](#01-project-overview) ·
[Trạng thái](#04-project-development-status) ·
[Kiến trúc](#06-system-architecture) ·
[API](#10-api-documentation) ·
[Cài đặt](#11-getting-started) ·
[Bảo mật](#13-security-policy) ·
[Bản quyền](#19-license--copyright)

</div>

---

## Mục lục

| Tổng quan | Kỹ thuật | Vận hành | Quản trị dự án |
|---|---|---|---|
| [01. Project Overview](#01-project-overview) | [05. Technology Stack](#05-technology-stack) | [11. Getting Started](#11-getting-started) | [16. AI-Assisted Development](#16-ai-assisted-development) |
| [02. Business Model](#02-business-model) | [06. System Architecture](#06-system-architecture) | [12. Testing & Quality Assurance](#12-testing--quality-assurance) | [17. Project Roadmap](#17-project-roadmap) |
| [03. Key Features](#03-key-features) | [07. Business Workflow](#07-business-workflow) | [13. Security Policy](#13-security-policy) | [18. Contributors & Ownership](#18-contributors--ownership) |
| [04. Development Status](#04-project-development-status) | [08. Repository Structure](#08-repository-structure) | [14. Git Workflow](#14-git-workflow) | [19. License & Copyright](#19-license--copyright) |
| | [09. Database Architecture](#09-database-architecture) | [15. Deployment & Infrastructure](#15-deployment--infrastructure) | |
| | [10. API Documentation](#10-api-documentation) | | |

> **Quy ước trạng thái** dùng trong toàn bộ tài liệu, khớp với các sơ đồ trong [`docs/architecture/`](docs/architecture/):
> **Completed**: có code, có test và đang được dùng ·
> **In Progress**: đã có một phần, ví dụ API có code và test nhưng chưa có giao diện gọi tới ·
> **Planned**: chưa có code.

---

## 01. Project Overview

Real Estate Platform là hệ thống cho một **doanh nghiệp trung gian điều phối giao dịch bất động sản**. Thành viên tạo nguồn cung bằng cách đăng tin; doanh nghiệp kiểm duyệt tin, tiếp nhận nhu cầu của khách mua và phân công Sales chăm sóc.

| Hạng mục | Nội dung |
|---|---|
| Mục tiêu | Một nơi duy nhất để đăng tin, kiểm duyệt, công khai tin đã duyệt và quản lý khách hàng tiềm năng |
| Phạm vi hiện tại | Website công khai (thương hiệu mô phỏng **Asteria Property**, khu vực TP.HCM) chạy bằng dữ liệu từ API; backend cho xác thực, đăng tin, kiểm duyệt và tiếp nhận lead |
| Đối tượng sử dụng | Khách vãng lai · Thành viên (chủ nhà, môi giới) · Nhân viên kiểm duyệt · Quản trị · Sales |
| Mô hình kỹ thuật | Monorepo (pnpm + Turborepo); backend Modular Monolith (NestJS + Prisma + PostgreSQL) |

---

## 02. Business Model

Nghiệp vụ đã thống nhất (Phương án B). Cột bên phải cho biết mức độ đã có trong code.

| Quy tắc nghiệp vụ | Trong code |
|---|---|
| Khách hàng đăng ký và đăng nhập | API đăng ký, xác minh email, đăng nhập đã có; chưa có giao diện |
| Thành viên tự đăng bán bất động sản | API `/me/listings` (tạo, sửa, gửi duyệt, lưu trữ) đã có; chưa có giao diện |
| Doanh nghiệp kiểm duyệt tin đăng | API `/moderation/revisions` (duyệt có checklist, từ chối, yêu cầu sửa) đã có; chưa có giao diện |
| Chỉ công khai tin đã được duyệt | Đã thực thi ở backend: API công khai chỉ trả tin `PUBLISHED` có bản đã duyệt |
| Mọi yêu cầu tư vấn được chuyển về doanh nghiệp | Form tư vấn / xem nhà / bảng giá trên website gửi về `POST /leads` |
| Không công khai thông tin liên hệ riêng của người bán | Dữ liệu công khai không chứa tên, số điện thoại chủ nhà, địa chỉ đầy đủ hay tọa độ chính xác |
| Doanh nghiệp quản lý khách hàng qua CRM | Đã có xem danh sách lead (`GET /crm/leads`); phân công Sales và chuyển trạng thái lead chưa có |

---

## 03. Key Features

| Nhóm | Chức năng | Trạng thái |
|---|---|---|
| **Public Website** | 9 trang: trang chủ, danh mục, 4 trang quận, tin tức, wiki, phân tích; bản đồ có gom nhóm điểm | Completed |
| | Dữ liệu tin, dự án, tin Độc quyền, trang quận lấy từ API; lỗi thì giữ dữ liệu tĩnh | Completed |
| | Tin tức, wiki, phân tích (đang là dữ liệu tĩnh, chưa có API) | In Progress |
| **Authentication** | Đăng ký, xác minh email, đăng nhập, làm mới token, đăng xuất, quên / đặt lại mật khẩu, quản lý phiên | In Progress |
| | Gửi email thật (đang dùng `NoopEmailSender`) | Planned |
| **Member Dashboard** | Giao diện cho thành viên (`apps/web`, mới có khung Next.js) | Planned |
| **Admin Dashboard** | Giao diện duyệt tin, CRM, nhân sự (`apps/admin`, chưa có mã nguồn) | Planned |
| **Property & Listing Management** | Tin đăng có revision: nháp → gửi duyệt → công khai → lưu trữ | In Progress |
| | Tải ảnh / video tin đăng | Planned |
| **Moderation** | Hàng chờ, xem bản chờ duyệt, duyệt với checklist, từ chối, yêu cầu sửa; chặn tự duyệt tin của mình | In Progress |
| **CRM** | Tiếp nhận lead từ website | Completed |
| | Xem danh sách lead | In Progress |
| | Phân công Sales, pipeline, hoạt động chăm sóc, lịch hẹn | Planned |
| **RBAC** | 5 role (MEMBER, EMPLOYEE, TEAM_LEAD, ADMIN, SUPER_ADMIN), quyền theo role, guard ở backend | In Progress |
| | Giao diện / API quản lý người dùng và gán role | Planned |
| **Security** | Xem [13. Security Policy](#13-security-policy) | In Progress |

Chi tiết từng chức năng theo đối tượng sử dụng: [`docs/architecture/use-case.svg`](docs/architecture/use-case.svg).

---

## 04. Project Development Status

Bảng dưới không dùng tỷ lệ phần trăm. Trạng thái dựa trên code hiện có trong repository.

| Phân hệ | Trạng thái | Ghi chú |
|---|---|---|
| Website tĩnh (`dist/`) | **Completed** | 9 trang HTML; 5 endpoint API đang được gọi, có dữ liệu tĩnh dự phòng |
| API danh mục công khai | **Completed** | `GET /listings`, `/districts/:district/listings`, `/projects`, `/collections/:collection` |
| Tiếp nhận lead (`POST /leads`) | **Completed** | Có giới hạn tần suất theo IP |
| Cơ sở dữ liệu | **Completed** | 21 bảng, 8 migration; đã áp dụng lên Supabase (kiểm tra ngày 2026-12-15) |
| Xác thực & phân quyền (API) | **In Progress** | Backend và test xong; chưa có giao diện, email chưa gửi thật |
| Đăng tin & kiểm duyệt (API) | **In Progress** | Backend và test xong; chưa có giao diện |
| CRM | **In Progress** | Có tiếp nhận và xem lead; chưa có phân công, pipeline |
| `apps/web` (Next.js) | **In Progress** | Mới có `layout.tsx`, `page.tsx`; chưa gọi API |
| Docker + Nginx | **In Progress** | Có cấu hình; chưa chạy thử; Dockerfile chưa có bước build |
| `apps/admin` (React + Vite) | **Planned** | Mới có `package.json`, `tsconfig.json` |
| Media storage | **Planned** | Module `real-estate/media` còn trống |
| Content API (tin tức, wiki) | **Planned** | Module `content/*` còn trống |
| Organization, Brokerage (nhân sự, hoa hồng, giao dịch) | **Planned** | Module còn trống |
| CI/CD (GitHub Actions) | **Planned** | Repository chưa có `.github/workflows` |
| Triển khai production, sao lưu, giám sát | **Planned** | |

Trạng thái từng module backend được đọc tự động từ thư mục mã nguồn: [`docs/architecture/system-architecture.svg`](docs/architecture/system-architecture.svg).

---

## 05. Technology Stack

Phiên bản lấy từ `package.json` của từng ứng dụng.

| Lớp | Công nghệ | Trạng thái |
|---|---|---|
| Frontend (đang chạy) | HTML, CSS, JavaScript thuần; Leaflet 1.9.4 + Leaflet.markercluster 1.5.3 (CDN unpkg) | Completed |
| Frontend (dự kiến) | Next.js ^14.2 + React ^18.3 + Tailwind ^3.4 (`apps/web`); React ^18.3 + Vite ^5.2 (`apps/admin`) | In Progress / Planned |
| Backend | NestJS ^12.0 (ESM), Express (`@nestjs/platform-express`) | Completed |
| Validation | Zod 4.6.7 (Standard Schema, `@Body({ schema })`) | Completed |
| Database | PostgreSQL trên Supabase (kết nối SSL, RLS bật) | Completed |
| ORM | Prisma 7.10.1 + `@prisma/adapter-pg` | Completed |
| Authentication | `@nestjs/jwt` 12.0.5 (access token), refresh token dạng opaque trong cookie HttpOnly, `@node-rs/argon2` 2.2.2 | In Progress |
| Rate limiting | `@nestjs/throttler` 6.8.0 (lưu trong bộ nhớ tiến trình) | Completed |
| API docs | `@nestjs/swagger` 12.1.3 (tắt ở production) | Completed |
| Package manager | pnpm 9.0.0 | Completed |
| Monorepo | Turborepo ^2.0 + pnpm workspaces | Completed |
| Ngôn ngữ | TypeScript ^6.0 (API), ^5.4 (web, admin) | Completed |
| Testing | Vitest ^4.1 (unit, e2e, contract, integration) | Completed |
| Lint / format | oxlint ^1.58 (type-aware), Prettier ^3.4 | Completed |
| Infrastructure | Docker (Node 20 Alpine), Nginx Alpine, PostgreSQL 16, Redis 7 | In Progress |
| CI/CD | GitHub Actions | Planned |

> Máy phát triển hiện dùng Node.js 22; các Dockerfile đang dùng `node:20-alpine`. Cần thống nhất phiên bản trước khi triển khai.

---

## 06. System Architecture

<p align="center">
  <img src="docs/architecture/system-architecture.svg" alt="Kiến trúc hệ thống" width="100%">
</p>

| Thành phần | Trách nhiệm | Giao tiếp | Trạng thái |
|---|---|---|---|
| Public Website (`dist/`) | Hiển thị tin, dự án, trang quận; nhận form tư vấn | `fetch` tới `/api/v1` (timeout 4 giây, lỗi thì giữ dữ liệu tĩnh) | Completed |
| Member Dashboard (`apps/web`) | Đăng ký, đăng nhập, quản lý tin của thành viên | Sẽ gọi `/api/v1/auth`, `/api/v1/me/listings` | Planned |
| Admin Dashboard (`apps/admin`) | Duyệt tin, CRM, nhân sự, hoa hồng | Sẽ gọi `/api/v1/moderation`, `/api/v1/crm` | Planned |
| Backend API (`apps/api`) | Quyền hạn, trạng thái tin, kiểm duyệt, lọc dữ liệu riêng tư | REST `/api/v1`; Prisma tới PostgreSQL | Completed / In Progress |
| Database | Lưu trữ toàn bộ dữ liệu nghiệp vụ | PostgreSQL (Supabase), SSL + CA riêng | Completed |
| Media Storage | Lưu ảnh, video tin đăng | Chưa có; ảnh hiện nằm trong `dist/assets` hoặc là URL | Planned |
| Infrastructure | Reverse proxy, container | Nginx → web / api (cấu hình trong `infrastructure/`) | In Progress |

Sơ đồ chi tiết:
- [Xác thực & phân quyền](docs/architecture/authentication-flow.svg)
- [Đăng tin → kiểm duyệt → công khai](docs/architecture/listing-sequence.svg)

---

## 07. Business Workflow

<p align="center">
  <img src="docs/architecture/workflow.svg" alt="Workflow nghiệp vụ" width="100%">
</p>

---

## 08. Repository Structure

<p align="center">
  <img src="docs/architecture/folder-structure.svg" alt="Cấu trúc thư mục" width="100%">
</p>

```text
.
├── apps/
│   ├── api/                  Backend NestJS + Prisma (modular monolith)
│   │   ├── prisma/           schema.prisma và 8 migration SQL
│   │   ├── src/
│   │   │   ├── common/       Bộ lọc lỗi, request ID, che dữ liệu nhạy cảm trong log
│   │   │   ├── config/       Đọc và kiểm tra biến môi trường
│   │   │   ├── database/     PrismaService
│   │   │   ├── modules/      brokerage, content, crm, identity, organization, platform, real-estate
│   │   │   └── scripts/      Script nạp dữ liệu website (seed)
│   │   └── test/             Test e2e, contract, integration
│   ├── web/                  Next.js (khung)
│   └── admin/                React + Vite (chưa có mã nguồn)
├── dist/                     Website tĩnh đang chạy
├── docs/
│   ├── architecture/         9 sơ đồ SVG + index.html
│   └── assets/               Banner README
├── infrastructure/
│   ├── docker/               Dockerfile và docker-compose.yml
│   └── nginx/                nginx.conf
├── packages/                 api-client, config, contracts, ui, utils
├── tools/                    preview-server.mjs, architecture-docs.mjs
├── package.json · pnpm-workspace.yaml · pnpm-lock.yaml · turbo.json
└── README.md · LICENSE
```

| Thư mục | Trách nhiệm |
|---|---|
| `apps/api/src/modules/<context>/<module>` | Mỗi thư mục là một nghiệp vụ; thư mục còn trống là phần dự kiến |
| `apps/api/test/support` | Bản giả (fake) của các port, dùng cho test e2e không cần database |
| `dist/*-api.js` | Gọi API và thay dữ liệu tĩnh; `dist/*-data.js` là dữ liệu dự phòng |
| `docs/architecture` | Sinh lại bằng `node tools/architecture-docs.mjs`; lệnh này báo lỗi nếu sơ đồ không còn khớp code |
| `.github` | CONTRIBUTING, SECURITY, CODEOWNERS |

Tệp Markdown nội bộ (PRD, hướng dẫn AI agent) chỉ giữ trên máy; `.gitignore` chặn `*.md` trừ các tài liệu công khai.

---

## 09. Database Architecture

<p align="center">
  <img src="docs/architecture/database-erd.svg" alt="Sơ đồ cơ sở dữ liệu" width="100%">
</p>

Số liệu đối chiếu với [`apps/api/prisma/schema.prisma`](apps/api/prisma/schema.prisma):

| Chỉ số | Giá trị |
|---|---|
| Bảng (model) | 21 |
| Khóa chính | 21: 19 khóa đơn, 2 khóa ghép (`user_roles`, `role_permissions`) |
| Khóa ngoại (quan hệ có `fields`) | 28 |
| Enum | 15 |
| Migration | 8, từ `identity_auth` đến `listing_district_placements` |

| Nhóm | Bảng |
|---|---|
| Định danh & phân quyền | `users`, `profiles`, `sessions`, `email_verification_tokens`, `password_reset_tokens`, `roles`, `user_roles`, `permissions`, `role_permissions` |
| Bất động sản | `locations`, `categories`, `properties`, `listings`, `listing_revisions`, `moderation_decisions` |
| Hiển thị website | `advisors`, `projects`, `listing_showcases`, `listing_district_placements` |
| CRM | `contacts`, `leads` |

Bảo vệ dữ liệu ở tầng database: Row Level Security bật trên cả 21 bảng, và quyền của role `anon` / `authenticated` bị thu hồi, để Data API công khai của Supabase không đọc được bảng.

---

## 10. API Documentation

| Hạng mục | Nội dung |
|---|---|
| Base URL (local) | `http://127.0.0.1:4000/api/v1` |
| Versioning | Theo URI, mặc định `v1` (`enableVersioning`, `defaultVersion: '1'`) |
| Authentication | `Authorization: Bearer <access token>` (JWT, mặc định 15 phút); refresh token trong cookie HttpOnly, `SameSite=Lax`, `Path=/api/v1/auth` |
| Authorization | `@Public()` cho route công khai; `@Roles(...)` theo role; `@RequirePermissions(...)` theo quyền của role |
| Request ID | Header `x-request-id` (nhận từ client nếu hợp lệ, luôn trả về trong phản hồi) |
| Swagger | `/api/docs` khi `SWAGGER_ENABLED=true`; mặc định bật ở development, tắt ở production; Nginx chặn đường dẫn này |
| Danh sách đầy đủ | 36 endpoint, sinh từ controller: [`docs/architecture/api-endpoints.svg`](docs/architecture/api-endpoints.svg) |

**Nhóm API**

| Nhóm | Endpoint | Truy cập |
|---|---|---|
| Danh mục công khai | `GET /categories`, `/locations`, `/listings`, `/listings/:slug`, `/projects`, `/projects/:slug`, `/collections/:collection`, `/districts/:district/listings` | Công khai |
| Lead | `POST /leads` | Công khai, giới hạn tần suất |
| Xác thực | `POST /auth/register`, `verify-email`, `resend-verification`, `login`, `refresh`, `logout`, `logout-all`, `forgot-password`, `reset-password`; `GET /auth/me`; `GET`, `DELETE /auth/sessions` | Công khai hoặc cần đăng nhập |
| Tin của thành viên | `POST`, `GET /me/listings`; `GET`, `PATCH /me/listings/:listingId`; `POST …/submit`, `…/archive` | Role `MEMBER` |
| Kiểm duyệt | `GET /moderation/revisions`, `GET …/:revisionId`; `POST …/approve`, `…/reject`, `…/request-changes` | Quyền `real_estate.listings.moderate` |
| CRM | `GET /crm/leads` | Quyền `crm.leads.read` |
| Quản trị | `GET /identity/roles` | Role `ADMIN`, `SUPER_ADMIN` |
| Hệ thống | `GET /health/live`, `/health/ready` | Công khai |

**Định dạng phản hồi**

Danh sách có phân trang:

```json
{ "items": [], "page": 1, "pageSize": 20, "totalItems": 0, "totalPages": 0 }
```

Lỗi (mọi endpoint dùng chung một định dạng, không lộ chi tiết lỗi database):

```json
{
  "statusCode": 401,
  "error": "Unauthorized",
  "code": "AUTH_INVALID_CREDENTIALS",
  "message": "…",
  "requestId": "…",
  "path": "/api/v1/auth/login",
  "timestamp": "2026-12-15T00:00:00.000Z"
}
```

`code` là mã lỗi ổn định cho giao diện; `details` (danh sách tên trường) chỉ xuất hiện ở lỗi 4xx.

---

## 11. Getting Started

Các lệnh dưới đây đã được chạy trên môi trường phát triển của dự án (Windows, Node.js 22.14, pnpm 9.0).

**1. Clone và cài đặt**

```bash
git clone https://github.com/ThongTranNhi/website-Bat-Dong_san-.git
cd website-Bat-Dong_san-
pnpm install
```

**2. Biến môi trường**: tạo `apps/api/.env` (đã nằm trong `.gitignore`). Danh sách lấy từ `apps/api/src/config/env.ts`:

| Biến | Bắt buộc | Mặc định | Ý nghĩa |
|---|---|---|---|
| `DATABASE_URL` | Có | | Chuỗi kết nối PostgreSQL cho API |
| `DIRECT_URL` | Không | | Kết nối trực tiếp cho Prisma CLI (migrate) |
| `DATABASE_SSL_CA_PATH` | Không | | File CA (PEM) để xác minh SSL của Supabase; thư mục `apps/api/certs/` bị bỏ qua khỏi Git |
| `JWT_ACCESS_SECRET` | Có | | Khóa ký access token, tối thiểu 32 byte |
| `JWT_ACCESS_TTL` | Không | `15m` | Hạn access token (1m–1h) |
| `JWT_ISSUER` / `JWT_AUDIENCE` | Không | `real-estate-api` / `real-estate-platform` | |
| `REFRESH_TOKEN_TTL_DAYS` | Không | `30` | |
| `EMAIL_VERIFICATION_TTL_MINUTES` / `PASSWORD_RESET_TTL_MINUTES` | Không | `30` | |
| `AUTH_COOKIE_NAME` | Không | `real_estate_refresh` | |
| `CORS_ORIGINS` | Không | `http://localhost:3000,http://localhost:5173` khi development | Danh sách origin, phân cách bằng dấu phẩy; thêm `http://127.0.0.1:4173` để website tĩnh gọi được API |
| `SWAGGER_ENABLED` | Không | bật khi không phải production | |
| `TRUST_PROXY` | Không | `false` | Bật khi API chạy sau Nginx |
| `API_PORT` | Không | `4000` | |
| `NODE_ENV` | Không | `development` | |

> `apps/api/.env.example` hiện chưa khớp với danh sách trên (còn tên biến cũ như `JWT_SECRET`). Hãy làm theo bảng này.

**3. Cơ sở dữ liệu: migration và dữ liệu mẫu**

```bash
cd apps/api
pnpm exec prisma migrate deploy        # áp dụng 8 migration
pnpm run build                         # cần build trước khi chạy script seed

# Mỗi script chạy thử trước (không ghi), thêm --apply để ghi. Chạy đúng thứ tự:
node dist/scripts/seed-website-catalog.js --apply
node dist/scripts/seed-website-projects.js --apply
node dist/scripts/seed-website-showcase.js --apply
node dist/scripts/seed-website-districts.js --apply
```

> Với database production, mỗi lần migrate hoặc seed đều cần người phụ trách duyệt trước.

**4. Chạy backend và website**

```bash
# Terminal 1: API (http://127.0.0.1:4000)
cd apps/api
pnpm run dev

# Terminal 2: website tĩnh (http://127.0.0.1:4173), chạy từ thư mục gốc
node tools/preview-server.mjs
```

**5. Kiểm tra kết nối**

```bash
curl http://127.0.0.1:4000/api/v1/health/ready
curl "http://127.0.0.1:4000/api/v1/listings?pageSize=1"
```

Khi chạy trên `127.0.0.1` hoặc `localhost`, website tự gọi `http://127.0.0.1:4000/api/v1`; ở môi trường khác, website gọi `/api/v1` cùng domain.

> Các lệnh gốc `pnpm dev` / `pnpm build` (Turborepo) cũng chạy `apps/web` và `apps/admin`, vốn chưa hoàn thiện; chưa được xác minh.

---

## 12. Testing & Quality Assurance

Chạy trong `apps/api`:

| Kiểm tra | Lệnh | Trạng thái |
|---|---|---|
| Lint | `pnpm run lint` (oxlint type-aware; dự án không dùng ESLint cho API) | Completed |
| Type checking | `pnpm run typecheck` | Completed |
| Unit test | `pnpm run test:unit` (các `*.spec.ts` cạnh mã nguồn) | Completed |
| E2E / contract test | `pnpm run test:e2e` (HTTP thật qua NestJS, port giả lập database; contract test chạy JS của website trong sandbox để đối chiếu dữ liệu) | Completed |
| Toàn bộ | `pnpm test` (45 file, 285 test tại thời điểm viết) | Completed |
| Integration test | `pnpm run test:integration` (cần PostgreSQL cục bộ và `TEST_DATABASE_URL`) | In Progress |
| Production build | `pnpm run build` | Completed |
| End-to-end trên trình duyệt | Kiểm tra thủ công bằng Chrome headless trong quá trình phát triển; chưa có bộ test tự động | Planned |
| Security testing | Chưa có quét tự động (SAST, dependency audit) | Planned |
| CI chạy các bước trên | | Planned |

> Khi đang chạy `pnpm run dev`, chạy test với `--maxWorkers=4` để tránh test `trust-proxy` bị quá thời gian.

---

## 13. Security Policy

Chính sách đầy đủ và cách báo cáo lỗ hổng: [`.github/SECURITY.md`](.github/SECURITY.md).

| Cơ chế | Đã triển khai | Dự kiến |
|---|---|---|
| Authentication | JWT access token ngắn hạn; refresh token opaque, lưu bản băm, xoay vòng mỗi lần làm mới; dùng lại token cũ thì thu hồi cả chuỗi phiên | Gửi email xác minh thật |
| Authorization | Guard toàn cục: AuthGuard → RolesGuard → PermissionsGuard; kiểm tra quyền sở hữu tin ở backend; không cho tự duyệt tin của mình | Giao diện quản lý role |
| Password hashing | Argon2 (`@node-rs/argon2`); so với hash giả khi email không tồn tại để chống dò tài khoản | |
| Input validation | Zod cho body, params, query | |
| Rate limiting | Theo IP: thông tin đăng nhập 10 lần/phút, refresh 30 lần/phút, form công khai 5 lần/10 phút | Lưu bộ đếm dùng chung (Redis) khi chạy nhiều instance |
| Secret management | Secret chỉ ở `.env` (bị `.gitignore` chặn); kiểm tra độ dài khóa JWT khi khởi động | GitHub Secrets / secret manager khi có CI/CD |
| Data privacy | API công khai không trả thông tin liên hệ chủ nhà, địa chỉ đầy đủ, tọa độ chính xác; log được che chuỗi kết nối và mật khẩu; sự kiện bảo mật không chứa mật khẩu hay token | |
| File upload security | Chưa có chức năng tải file | Kiểm tra loại, kích thước, quét file khi làm module media |
| Audit logging | 10 loại sự kiện bảo mật (đăng ký, đăng nhập thành công / thất bại, dùng lại refresh token, đăng xuất, đặt lại mật khẩu…) ghi dạng JSON qua logger ứng dụng | Nhật ký kiểm toán lưu bất biến trong database (module `platform/audit-logs`) |
| Database protection | RLS bật trên 21/21 bảng, thu hồi quyền `anon`/`authenticated`; SSL có xác minh CA; lỗi Prisma không lộ ra phản hồi | Sao lưu định kỳ và thử khôi phục |
| Transport & headers | CORS theo danh sách origin; Swagger tắt ở production | HTTPS ở Nginx, security headers (CSP, HSTS) |

---

## 14. Git Workflow

| Quy tắc | Áp dụng |
|---|---|
| Công cụ | Git CLI cho thao tác cục bộ; GitHub CLI (`gh`) cho PR, Actions khi được cài |
| Nhánh | `main` là nhánh production; làm việc trên nhánh ngắn `feature/…`, `fix/…`, `hotfix/…`, `refactor/…`, `docs/…`, `test/…`, `chore/…` |
| Git Worktree | Mỗi AI agent làm song song dùng một worktree và một nhánh riêng |
| Pull Request & Code Review | Mọi thay đổi vào `main` qua Pull Request và được review; người review theo [`.github/CODEOWNERS`](.github/CODEOWNERS) |
| Commit | [Conventional Commits](https://www.conventionalcommits.org/): `type(scope): mô tả`; mỗi commit một thay đổi có nghĩa |
| Cấm | Force push; push thẳng vào `main`; commit secret hoặc file `.env` |
| Branch protection, Required CI checks | Planned: cần bật trên GitHub sau khi có CI |

Chi tiết: [`.github/CONTRIBUTING.md`](.github/CONTRIBUTING.md).

---

## 15. Deployment & Infrastructure

<p align="center">
  <img src="docs/architecture/deployment-architecture.svg" alt="Kiến trúc triển khai" width="100%">
</p>

| Hạng mục | Hiện trạng | Trạng thái |
|---|---|---|
| Database migration | `prisma migrate deploy` chạy thủ công, có duyệt; migration luôn chạy trước khi bật API mới | Completed |
| Health check | `GET /api/v1/health/live` (tiến trình), `GET /api/v1/health/ready` (có kiểm tra database) | Completed |
| Docker | `infrastructure/docker/docker-compose.yml`: nginx, web, api, admin, postgres, redis; chưa chạy thử | In Progress |
| Nginx | `/` → web:3000, `/api/` → api:4000, chặn `/api/docs` | In Progress |
| VPS | | Planned |
| GitHub Actions | | Planned |
| Staging environment | | Planned |
| Production environment | | Planned |
| Database backup | | Planned |
| Rollback strategy | Dự kiến: migration có kế hoạch tương thích ngược; giữ ảnh Docker bản trước để quay lại | Planned |

```bash
# Chạy từ thư mục gốc (chưa được xác minh)
docker compose -f infrastructure/docker/docker-compose.yml up -d
```

---

## 16. AI-Assisted Development

Dự án được phát triển với sự hỗ trợ của công cụ AI (Claude, Codex). Các công cụ này là công cụ hỗ trợ, **không phải chủ sở hữu** mã nguồn. Quy tắc bắt buộc:

1. Đọc PRD, kiến trúc, contracts và schema trước khi viết code.
2. Tuân thủ kiến trúc Modular Monolith và ranh giới module.
3. Chỉ làm trong phạm vi được giao; không tự thay đổi nghiệp vụ.
4. Mỗi agent làm song song dùng một Git Worktree và một nhánh riêng.
5. Không tự commit, push, merge hoặc deploy khi chưa được chủ dự án cho phép; mỗi lần cho phép chỉ áp dụng cho một thao tác.
6. Mọi thay đổi phải qua kiểm thử (lint, typecheck, test, build khi cần) và code review.
7. Khi bàn giao phải báo cáo file thay đổi, kết quả kiểm thử, phần chưa chạy được và rủi ro còn lại.
8. Không đưa secret, mật khẩu hay dữ liệu cá nhân vào prompt, log, commit hoặc tài liệu.

---

## 17. Project Roadmap

| Giai đoạn | Nội dung | Trạng thái |
|---|---|---|
| 1. Analysis | PRD, mô hình nghiệp vụ Phương án B, kiến trúc Monorepo + Modular Monolith | Completed |
| 2. Front-end | Website tĩnh 9 trang | Completed |
| | Member Dashboard (`apps/web`), Admin Dashboard (`apps/admin`) | Planned |
| 3. Backend | Xác thực, đăng tin, kiểm duyệt, lead; API cho website công khai | In Progress |
| | Media, content, phân công lead, nhân sự, hoa hồng, thông báo | Planned |
| 4. Testing | 285 test tự động cho API | In Progress |
| | Integration test với database thật trong CI, E2E trình duyệt, quét bảo mật | Planned |
| 5. Deploy | Docker, Nginx, VPS, GitHub Actions, sao lưu, giám sát | Planned |

---

## 18. Contributors & Ownership

| Vai trò | Người / công cụ |
|---|---|
| Project Owner | Trần Hoàng Thông ([@ThongTranNhi](https://github.com/ThongTranNhi)) |
| Maintainer | Trần Hoàng Thông |
| Developer | Trần Hoàng Thông |
| AI Development Tools | Claude (Anthropic), Codex (OpenAI): công cụ hỗ trợ viết code và tài liệu; không có quyền sở hữu mã nguồn |

Người chịu trách nhiệm review: [`.github/CODEOWNERS`](.github/CODEOWNERS) · Lịch sử thay đổi: [`docs/CHANGELOG.md`](docs/CHANGELOG.md)

---

## 19. License & Copyright

**Copyright © 2026 Trần Hoàng Thông. All rights reserved.**

This repository and its original source code, documentation, system architecture, database design, business logic, and proprietary assets are protected by applicable intellectual property laws.

Unauthorized copying, modification, redistribution, publication, sublicensing, or commercial use is prohibited without prior written permission from the applicable copyright owner.

Third-party libraries, dependencies, and assets remain subject to their respective licenses. See [`docs/NOTICE.md`](docs/NOTICE.md).

Việc repository được công khai trên GitHub không đồng nghĩa với việc mã nguồn được cấp giấy phép mã nguồn mở.

[LICENSE](LICENSE) · [COPYRIGHT](docs/COPYRIGHT.md) · [NOTICE](docs/NOTICE.md)

---

<div align="center">
<sub>Real Estate Platform · Copyright © 2026 Trần Hoàng Thông. All rights reserved.</sub>
</div>
