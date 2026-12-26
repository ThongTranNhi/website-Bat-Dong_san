<div align="center">

<img src="docs/assets/banner.svg" alt="Real Estate Platform — Enterprise Real Estate Marketplace &amp; Brokerage Management System" width="100%">

# REAL ESTATE PLATFORM

**Enterprise Real Estate Marketplace & Brokerage Management System**

Nền tảng quản lý, đăng tin và môi giới bất động sản: thành viên đăng bán tài sản, doanh nghiệp kiểm duyệt nội dung<br>
và quản lý tập trung toàn bộ quy trình tư vấn, chăm sóc khách hàng.

[![Business Demo](https://img.shields.io/badge/status-Business%20Demo-c5a880?style=flat-square&labelColor=0f172a)](#04-project-development-status)
[![License](https://img.shields.io/badge/license-proprietary-c5a880?style=flat-square&labelColor=0f172a)](LICENSE)
[![Architecture](https://img.shields.io/badge/architecture-modular%20monolith-c5a880?style=flat-square&labelColor=0f172a)](#06-system-architecture)
[![Docs](https://img.shields.io/badge/docs-9%20diagrams-c5a880?style=flat-square&labelColor=0f172a)](docs/architecture/)

[![CI](https://github.com/ThongTranNhi/website-Bat-Dong_san/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ThongTranNhi/website-Bat-Dong_san/actions/workflows/ci.yml)
[![CodeQL](https://github.com/ThongTranNhi/website-Bat-Dong_san/actions/workflows/codeql.yml/badge.svg?branch=main)](https://github.com/ThongTranNhi/website-Bat-Dong_san/actions/workflows/codeql.yml)
[![Website on Vercel](https://img.shields.io/badge/Website-Vercel-000000?style=flat-square&labelColor=0f172a&logo=vercel&logoColor=white)](https://asteria-web-seven.vercel.app/)
[![Admin on Vercel](https://img.shields.io/badge/Admin-Vercel-000000?style=flat-square&labelColor=0f172a&logo=vercel&logoColor=white)](https://asteria-admin.vercel.app/admin/)
[![API on Render](https://img.shields.io/badge/API-Render%20Free-46e3b7?style=flat-square&labelColor=0f172a&logo=render&logoColor=white)](https://asteria-api-wyb5.onrender.com/api/v1/health/ready)
[![Supabase](https://img.shields.io/badge/Database-Supabase-3ecf8e?style=flat-square&labelColor=0f172a&logo=supabase&logoColor=white)](#15-deployment--infrastructure)

[![NestJS](https://img.shields.io/badge/NestJS-12-e0234e?style=flat-square&labelColor=0f172a&logo=nestjs&logoColor=white)](apps/api/package.json)
[![Next.js](https://img.shields.io/badge/Next.js-15.5-ffffff?style=flat-square&labelColor=0f172a&logo=nextdotjs&logoColor=white)](apps/web/package.json)
[![React](https://img.shields.io/badge/React-19%20·%2018-61dafb?style=flat-square&labelColor=0f172a&logo=react&logoColor=white)](apps/admin/package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178c6?style=flat-square&labelColor=0f172a&logo=typescript&logoColor=white)](apps/api/package.json)
[![Prisma](https://img.shields.io/badge/Prisma-7.10-5a67d8?style=flat-square&labelColor=0f172a&logo=prisma&logoColor=white)](apps/api/package.json)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-336791?style=flat-square&labelColor=0f172a&logo=postgresql&logoColor=white)](apps/api/prisma/schema.prisma)
[![pnpm](https://img.shields.io/badge/pnpm-9-f69220?style=flat-square&labelColor=0f172a&logo=pnpm&logoColor=white)](package.json)
[![Turborepo](https://img.shields.io/badge/Turborepo-2-ef4444?style=flat-square&labelColor=0f172a&logo=turborepo&logoColor=white)](turbo.json)
[![Vitest](https://img.shields.io/badge/Vitest-4-6e9f18?style=flat-square&labelColor=0f172a&logo=vitest&logoColor=white)](apps/api/package.json)

[Live Demo](#live-demo--deployment) ·
[Hình ảnh sản phẩm](#product-showcase) ·
[Tổng quan](#01-project-overview) ·
[Trạng thái](#04-project-development-status) ·
[Kiến trúc](#06-system-architecture) ·
[API](#10-api-documentation) ·
[Cài đặt](#11-getting-started) ·
[Bảo mật](#13-security-policy) ·
[Bản quyền](#19-license--copyright)

</div>

---

## Project Information

| | |
|---|---|
| **Tên dự án** | Asteria Property |
| **Loại dự án** | Enterprise Real Estate Marketplace & Brokerage Management System |
| **Chủ sở hữu** | Trần Hoàng Thông |
| **Repository** | [github.com/ThongTranNhi/website-Bat-Dong_san](https://github.com/ThongTranNhi/website-Bat-Dong_san) |
| **Môi trường hiện tại** | Business Demo: Email và CCCD là bước xác minh **minh họa**, không gửi email, không thu giấy tờ thật |
| **Nhánh production** | `main` (mọi thay đổi đi qua Pull Request và CI bắt buộc) |
| **Ngôn ngữ tài liệu** | Tiếng Việt, thuật ngữ kỹ thuật tiếng Anh |
| **Giấy phép** | Proprietary, Copyright © 2026 Trần Hoàng Thông. All rights reserved |

---

## Live Demo & Deployment

Hệ thống chạy trên **Vercel (Website, Admin) → Render Free (API NestJS, Singapore) → Supabase (PostgreSQL 17 + Storage)**,
CI/CD bằng GitHub Actions. Mọi trạng thái dưới đây được kiểm tra trực tiếp ngày **2026-12-26**.

### Deployment Links

| Thành phần | Nền tảng | URL | Đã deploy | Đã kiểm tra (2026-12-26) |
|---|---|---|---|---|
| Official Website | Vercel | [asteria-web-seven.vercel.app](https://asteria-web-seven.vercel.app/) | Có | HTTP 200; trang tĩnh, đăng nhập, đăng ký và proxy `/api/v1/*` hoạt động |
| Admin Dashboard | Vercel | [asteria-admin.vercel.app/admin/](https://asteria-admin.vercel.app/admin/) | Có | HTTP 200; trang đăng nhập nội bộ |
| Backend API | Render | [asteria-api-wyb5.onrender.com](https://asteria-api-wyb5.onrender.com/api/v1/health/live) | Có | API phục vụ dưới `/api/v1`; gốc `/` trả 404 theo thiết kế |
| Health Live | Render | [`/api/v1/health/live`](https://asteria-api-wyb5.onrender.com/api/v1/health/live) | Có | `200 {"status":"ok"}` |
| Health Ready | Render | [`/api/v1/health/ready`](https://asteria-api-wyb5.onrender.com/api/v1/health/ready) | Có | `200`, `database: up` |
| Public Listings API | Render | [`/api/v1/listings`](https://asteria-api-wyb5.onrender.com/api/v1/listings) | Có | `200`, chỉ trả trường công khai, không có thông tin liên hệ chủ nhà |
| Database & Storage | Supabase | PostgreSQL + Supabase Storage (không công khai đường dẫn quản trị) | Có | 15/15 migration đã áp dụng, kiểm tra sau migration đạt; API kết nối được (Health Ready) |
| CI/CD | GitHub Actions | [Actions](https://github.com/ThongTranNhi/website-Bat-Dong_san/actions) | Có | CI và CodeQL xanh trên `main` |
| Security | GitHub CodeQL | [Security](https://github.com/ThongTranNhi/website-Bat-Dong_san/security) | Có | CodeQL chạy trên mỗi PR và mỗi lần merge; ruleset chặn merge khi có cảnh báo mức High trở lên |

**Mức độ hoàn thành:** đã **deploy** và đã **kiểm tra URL / health check / CI** như bảng trên. **Nghiệm thu end-to-end online**
(đăng ký → xác minh demo → đăng tin → kiểm duyệt → CRM trên môi trường thật) **chưa thực hiện**, nên hệ thống chưa được tuyên
bố hoàn tất production.

> **Render Free:** sau 15 phút không có request, API ngủ; request đầu tiên mất khoảng 1 phút để khởi động lại.
> Trước buổi demo, mở **Health Ready** một lần để đánh thức service.

---

## Product Showcase

Ảnh chụp trực tiếp từ bản đã deploy ngày 2026-12-26 (desktop 1440 × 900, mobile 390 × 844), dữ liệu demo công khai.
Thông tin liên hệ hiển thị trên thẻ tin là của **chuyên viên tư vấn demo** (số điện thoại minh họa, che một phần), không phải
của chủ nhà. Toàn bộ ảnh nằm trong [`docs/assets/deployment/`](docs/assets/deployment/).

### Public Website

<p align="center">
  <img src="docs/assets/deployment/website/homepage.webp" alt="Trang chủ Asteria Property: ảnh nền dự án, ô tìm kiếm theo khu vực và các tab Mua nhà, Thuê nhà, Dự án" width="100%">
</p>
<p align="center"><b>Trang chủ</b>: tìm kiếm theo khu vực, dự án hoặc tên đường, chuyển nhanh giữa Mua nhà / Thuê nhà / Dự án.</p>

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/deployment/website/property-listings.webp" alt="Danh sách nhà đất bán với thẻ tin gồm ảnh, giá, diện tích, số phòng và khu vực" width="100%"><br>
      <b>Danh sách bất động sản</b><br>Thẻ tin có ảnh, giá, diện tích, số phòng, khu vực, nhãn xác thực; sắp xếp và lọc theo loại hình, khu vực, diện tích.
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/deployment/website/property-detail.webp" alt="Trang chi tiết dự án Lumière Riverside với thư viện ảnh, giá niêm yết và form đặt lịch xem nhà" width="100%"><br>
      <b>Chi tiết bất động sản</b><br>Thư viện ảnh, mặt bằng, 3D / sa bàn, vị trí và tiện ích, giá niêm yết, đặt lịch xem nhà với chuyên viên.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/deployment/website/search-filter.webp" alt="Kết quả tìm kiếm từ khóa Thảo Điền: 25 bất động sản, bản đồ thu hẹp về khu vực" width="100%"><br>
      <b>Tìm kiếm và lọc</b><br>Từ khóa "Thảo Điền" thu hẹp danh sách còn 25 tin, bản đồ tự thu về khu vực tương ứng.
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/deployment/website/property-map.webp" alt="Bản đồ bất động sản với các cụm tin và nhãn giá trên khu vực TP.HCM" width="100%"><br>
      <b>Bản đồ bất động sản</b><br>Gom cụm theo mật độ, nhãn giá trên từng tin, phóng to / thu nhỏ, đổi lớp bản đồ.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/deployment/website/projects.webp" alt="Trang danh mục Dự án với 56 dự án và bản đồ vị trí" width="100%"><br>
      <b>Dự án</b><br>Danh mục dự án F1 và giỏ hàng độc quyền, kèm bản đồ vị trí.
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/deployment/website/news.webp" alt="Trang tin tức bất động sản với bài nổi bật, bài xem nhiều và tin theo khu vực" width="100%"><br>
      <b>Tin tức</b><br>Bài nổi bật, bài được xem nhiều, tin theo khu vực; nội dung quản lý từ Admin.
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/assets/deployment/website/mobile-responsive.webp" alt="Trang chủ hiển thị trên màn hình điện thoại 390 x 844" width="300">
</p>
<p align="center"><b>Responsive Mobile</b>: trang chủ trên màn hình 390 × 844, menu thu gọn, ô tìm kiếm và nút bấm theo chiều rộng màn hình.</p>

### Authentication

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/deployment/authentication/register.webp" alt="Form đăng ký tài khoản: họ tên, email, số điện thoại, mật khẩu, đồng ý điều khoản" width="100%"><br>
      <b>Đăng ký</b><br>Email và số điện thoại chỉ dùng để đăng nhập, liên hệ; không hiển thị công khai. Business Demo: đăng ký 1 bước, không OTP.
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/deployment/authentication/login.webp" alt="Form đăng nhập bằng email hoặc số điện thoại và mật khẩu" width="100%"><br>
      <b>Đăng nhập</b><br>Email hoặc số điện thoại + mật khẩu, ghi nhớ đăng nhập.
    </td>
  </tr>
</table>

### Member Dashboard

Các màn hình sau cần tài khoản thành viên demo và **chưa được chụp**: tổng quan tài khoản, hồ sơ cá nhân, trung tâm xác minh
Email / CCCD (minh họa), form đăng bán và cho thuê, tải ảnh và chọn vị trí bản đồ, quản lý tin đăng, trạng thái chờ kiểm duyệt.
Chức năng đã có trong mã nguồn (`/tai-khoan`, `/tai-khoan/ho-so`, `/tai-khoan/xac-minh`, `/tai-khoan/dang-tin`,
`/tai-khoan/tin-dang`), xem [04. Development Status](#04-project-development-status).

### Admin Dashboard & CRM

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/deployment/admin/login.webp" alt="Trang đăng nhập Admin Dashboard của Asteria Property" width="100%"><br>
      <b>Đăng nhập Admin</b><br>Trang quản trị nội bộ dưới <code>/admin/</code>, chỉ dành cho nhân viên; mọi thao tác được ghi nhật ký.
    </td>
    <td width="50%" valign="top">
      <b>Màn hình bên trong (chưa chụp)</b><br>
      Tổng quan, danh sách và kiểm duyệt tin đăng, thành viên, nhân sự và phân quyền, khách hàng tiềm năng, CRM Kanban, lịch hẹn,
      giao dịch, nội dung Website, nhật ký kiểm toán. Cần tài khoản Admin demo được PM cho phép để chụp.
    </td>
  </tr>
</table>

### Deployment & CI/CD

<p align="center">
  <img src="docs/assets/deployment/infrastructure/health-check.webp" alt="Phản hồi của /api/v1/health/ready: status ok, database up" width="100%">
</p>
<p align="center"><b>Health Ready</b> trên Render: <code>{"status":"ok","checks":{"database":"up"}}</code>, API kết nối được Supabase.</p>

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/deployment/infrastructure/github-actions.webp" alt="Danh sách các lần chạy workflow GitHub Actions, tất cả thành công" width="100%"><br>
      <b>GitHub Actions</b><br>CI chạy trên mỗi PR và mỗi lần merge vào <code>main</code>: gitleaks, audit dependency, API lint / typecheck / unit / e2e / build, Web, Admin, website tĩnh.
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/deployment/infrastructure/codeql.webp" alt="Các lần chạy workflow CodeQL, tất cả thành công" width="100%"><br>
      <b>CodeQL Security Scanning</b><br>Phân tích bảo mật tĩnh trên mỗi PR và mỗi lần merge; ruleset của <code>main</code> chặn merge khi còn cảnh báo mức High trở lên.
    </td>
  </tr>
</table>

Sau khi merge vào `main`: Vercel tự deploy Website và Admin; Render chỉ deploy API khi mọi check của commit đạt
(`autoDeployTrigger: checksPass`); migration database không bao giờ chạy tự động. Ảnh Dashboard Vercel, Render và Supabase cần
đăng nhập tài khoản chủ dự án nên chưa có trong tài liệu.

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

**Phần đầu tài liệu:** [Project Information](#project-information) · [Live Demo & Deployment](#live-demo--deployment) · [Deployment Links](#deployment-links) · [Product Showcase](#product-showcase) · [Public Website](#public-website) · [Authentication](#authentication) · [Member Dashboard](#member-dashboard) · [Admin Dashboard & CRM](#admin-dashboard--crm) · [Deployment & CI/CD](#deployment--cicd)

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
| Khách hàng đăng ký và đăng nhập | API + giao diện `apps/web`: đăng ký 2 bước bằng email + mã OTP gửi qua email (Resend), đăng nhập bằng email / SĐT đã xác minh + mật khẩu hoặc mã email; migration đã áp dụng; chờ khóa Resend để gửi email thật |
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
| | Tin tức: bài viết do doanh nghiệp xuất bản lấy từ `GET /content/articles` (escape HTML, giữ dữ liệu tĩnh khi API lỗi); wiki, phân tích vẫn là dữ liệu tĩnh | In Progress |
| **Business Demo** (`DEMO_MODE=true`) | Đăng ký 1 bước không OTP (dùng được ngay, không đánh dấu email / số đã xác minh); đăng nhập bằng email + mật khẩu; ẩn đăng nhập bằng mã và quên mật khẩu qua email; trung tâm xác minh `/tai-khoan/xac-minh` với 2 bước **minh họa** (email, CCCD — không gửi email, không thu giấy tờ); backend chặn tạo / gửi tin khi chưa đủ 2 bước | In Progress |
| **Authentication** | Đăng ký 2 bước bằng email + mã OTP email; đăng nhập bằng email hoặc số điện thoại + mật khẩu, hoặc bằng mã email; khóa sau 5 lần sai, ghi nhớ đăng nhập, làm mới token, đăng xuất, quên mật khẩu bằng mã email, quản lý phiên | In Progress |
| | Gửi email thật qua Resend (code xong, migration đã áp dụng; cần khóa API và domain đã xác minh) | In Progress |
| | OTP qua SMS (giữ kiến trúc, chưa có nhà cung cấp; production tắt) | Planned |
| **Member Dashboard** | `apps/web`: header có menu tài khoản; tổng quan (số tin theo trạng thái, tiến độ xác minh), hồ sơ (họ tên, ngày tạo, trạng thái; đổi email / số qua mã khi có nhà cung cấp), xác minh tài khoản (Demo), bảo mật (đổi mật khẩu, phiên, yêu cầu xóa tài khoản), đăng tin 5 bước, "Tin đăng của tôi", "Tin nháp". Ảnh đại diện tải lên và xác minh CCCD thật là giai đoạn sau | In Progress |
| **Admin Dashboard** | `apps/admin` (React + Vite, `/admin/`): tổng quan, duyệt tin, lead (danh sách + Kanban), chi tiết lead, lịch hẹn, giao dịch, thống kê CRM, nội dung website (bài viết), báo cáo vi phạm, thông báo, cài đặt, nhân sự & phân quyền (tạo tài khoản nhân viên, đổi role, nhật ký kiểm toán). Menu theo quyền: Sales thấy lead được giao, Trưởng nhóm thấy toàn bộ CRM, Admin thấy vận hành | In Progress |
| **Property & Listing Management** | Tin đăng có revision: nháp → gửi duyệt → công khai → ẩn / hiện → hết hạn sau 30 ngày, gia hạn → lưu trữ | In Progress |
| | Ảnh tin đăng (3–20 ảnh, JPG/PNG/WebP ≤ 10 MB, chuyển WebP, bỏ EXIF/GPS, bucket riêng tư + URL ký) | In Progress |
| | Vị trí trên bản đồ (tìm địa chỉ qua OpenStreetMap Nominatim, bấm/kéo ghim, vị trí hiện tại; hiển thị chính xác hoặc gần đúng ~300 m) | In Progress |
| | Video tin đăng | Planned |
| **Moderation** | Hàng chờ, xem bản chờ duyệt, duyệt với checklist, từ chối, yêu cầu sửa; chặn tự duyệt tin của mình | In Progress |
| **CRM** | Tiếp nhận lead từ website (khách liên hệ doanh nghiệp, không bao giờ liên hệ chủ nhà) | Completed |
| | Phân công / nhận Sales, pipeline 8 trạng thái có kiểm tra chuyển trạng thái, lịch sử chăm sóc, ghi chú tư vấn, lịch hẹn xem nhà và kết quả, giao dịch (đặt cọc → ký → hoàn tất / hủy, hoa hồng), thống kê theo trạng thái / nguồn / nhân viên | In Progress (code + test xong; migration chờ duyệt) |
| **RBAC** | 5 role (MEMBER, EMPLOYEE, TEAM_LEAD, ADMIN, SUPER_ADMIN), quyền theo role, guard ở backend | In Progress |
| | Tạo tài khoản nhân viên, đổi role (chỉ gán role thấp hơn mình; thu hồi phiên ngay; ghi nhật ký kiểm toán) | In Progress (migration chờ duyệt) |
| **Vận hành nền tảng** | Báo cáo vi phạm tin đăng (nút “Báo cáo tin này” trong popup chi tiết của trang danh mục, chỉ với tin từ API; API công khai có chống spam; xử lý ở Admin → Báo cáo vi phạm), hotline website đọc từ Cài đặt (giữ số tĩnh khi API lỗi), thông báo trong ứng dụng (admin + trang "Thông báo" của thành viên; tự gửi khi tin được duyệt / từ chối / yêu cầu sửa), cài đặt hệ thống, nhật ký kiểm toán trong database | In Progress (migration chờ duyệt) |
| **Security** | Xem [13. Security Policy](#13-security-policy) | In Progress |

Chi tiết từng chức năng theo đối tượng sử dụng: [`docs/architecture/use-case.svg`](docs/architecture/use-case.svg).

---

## 04. Project Development Status

Bảng dưới không dùng tỷ lệ phần trăm. Trạng thái dựa trên code hiện có trong repository.

| Phân hệ | Trạng thái | Ghi chú |
|---|---|---|
| Website tĩnh (`dist/`) | **Completed** | 9 trang HTML; 5 endpoint API đang được gọi; dữ liệu tĩnh chỉ dùng khi API lỗi hoặc chậm (API trả 0 tin thì hiện 0 tin) |
| API danh mục công khai | **Completed** | `GET /listings`, `/districts/:district/listings`, `/projects`, `/collections/:collection` |
| Tiếp nhận lead (`POST /leads`) | **Completed** | Có giới hạn tần suất theo IP |
| Cơ sở dữ liệu | **In Progress** | 34 bảng (33 model + `_prisma_migrations`), 15 migration, cả 15 đã áp dụng lên Supabase (2 migration CRM / vận hành ngày 2026-12-25, sau sao lưu; kiểm tra sau migration đạt); schema khớp database; RLS bật 34/34 bảng, 0 quyền của `anon` / `authenticated` / `service_role` trên bảng (kiểm tra chỉ đọc ngày 2026-12-26), Data API bị chặn mọi thao tác. Chưa có sao lưu định kỳ |
| Xác thực & phân quyền (API) | **In Progress** | Backend, test và kiểm thử trực tiếp trên Supabase xong (email OTP là kênh chính; luồng SMS giữ nguyên); **chưa thử gửi email thật** (chờ khóa Resend và domain gửi) |
| Đăng tin & kiểm duyệt | **In Progress** | Backend, giao diện thành viên (`apps/web`) và giao diện kiểm duyệt (`apps/admin`) xong; duyệt / từ chối gửi thông báo cho thành viên và ghi nhật ký kiểm toán |
| CRM | **In Progress** | Pipeline, phân công, chăm sóc, lịch hẹn, giao dịch, thống kê: code + test xong. Migration `20261224090000_crm_pipeline`, `20261224100000_platform_operations` đã áp dụng lên Supabase ngày 2026-12-25 (sau sao lưu, được chủ dự án duyệt). Chưa nghiệm thu end-to-end online |
| `apps/web` (Next.js) | **In Progress** | Trang `/dang-ky`, `/dang-nhap`, `/quen-mat-khau`, `/tai-khoan` (gồm `/tai-khoan/dang-tin`, `/tai-khoan/tin-dang`) gọi API thật qua proxy `/api/v1`; nút Đăng nhập / Đăng ký trên header website `dist/` đã liên kết tới |
| Hosting (Vercel + Render) | **Completed** | Đã deploy: Website ([asteria-web-seven.vercel.app](https://asteria-web-seven.vercel.app/)) và Admin ([asteria-admin.vercel.app/admin/](https://asteria-admin.vercel.app/admin/)) trên Vercel, API ([asteria-api-wyb5.onrender.com](https://asteria-api-wyb5.onrender.com/api/v1/health/ready)) trên Render Free; cấu hình trong `render.yaml`, `apps/web/vercel.json`, `apps/admin/vercel.json`; health check đạt ngày 2026-12-26 |
| `apps/admin` (React + Vite) | **In Progress** | 15 trang quản trị gọi API thật; lint + typecheck + build đạt |
| Media storage | **Completed** | Supabase Storage, bucket riêng tư `listing-media` (chỉ WebP, ≤ 10 MB), ảnh đọc qua URL ký có hạn; `local` chỉ khi khai báo rõ cho phát triển |
| Content API (tin tức) | **In Progress** | `content/articles`: bài viết nháp → xuất bản → lưu trữ; trang tin tức `dist/news.html` hiển thị bài đã xuất bản |
| Organization, Brokerage (nhân sự, hoa hồng, giao dịch) | **Planned** | Module còn trống |
| CI/CD (GitHub Actions) | **Completed** | `ci.yml`: gitleaks, `pnpm audit` (chặn mức high), API lint / typecheck / unit / e2e / build, web build như Vercel, admin, website; `codeql.yml` (SAST); `smoke.yml` (sau mỗi deployment Vercel). Bản Preview chỉ đọc (không ghi vào database production). Deploy do Vercel / Render tự làm từ Git. Ruleset của `main`: bắt buộc PR, 7 check CI và CodeQL (chặn cảnh báo mức High trở lên) |
| Triển khai Business Demo, sao lưu, giám sát | **In Progress** | Website, Admin, API đã deploy và kiểm tra URL / health check (2026-12-26); **chưa nghiệm thu end-to-end online**. Sao lưu thủ công trước migration (`apps/api/scripts/db-release.mjs backup`, lưu ngoài repo); chưa có sao lưu định kỳ và giám sát |

> **Đã deploy Business Demo, chưa nghiệm thu end-to-end online.** Còn lại: nghiệm thu luồng đăng ký → xác minh minh họa → đăng tin → kiểm duyệt → CRM trên môi trường thật; xoay vòng `SUPABASE_SECRET_KEY` (mật khẩu database đã đổi); tắt hoặc giới hạn Data API của Supabase; chuyển CSP từ Report-Only sang thực thi sau khi theo dõi log; sao lưu định kỳ và giám sát; nhà cung cấp SMS và email thật (Business Demo không cần). Chi tiết: [`.github/SECURITY.md`](.github/SECURITY.md), [`docs/CHANGELOG.md`](docs/CHANGELOG.md).

Trạng thái từng module backend được đọc tự động từ thư mục mã nguồn: [`docs/architecture/system-architecture.svg`](docs/architecture/system-architecture.svg).

---

## 05. Technology Stack

Phiên bản lấy từ `package.json` của từng ứng dụng.

| Lớp | Công nghệ | Trạng thái |
|---|---|---|
| Frontend (đang chạy) | HTML, CSS, JavaScript thuần; Leaflet 1.9.4 + Leaflet.markercluster 1.5.3 (CDN unpkg) | Completed |
| Frontend (ứng dụng) | Next.js ^15.5 + React ^19.2 + Tailwind ^3.4 (`apps/web`, trang tài khoản thành viên); React ^18.3 + Vite ^5.2 (`apps/admin`) | Completed (đã deploy trên Vercel) |
| Backend | NestJS ^12.0 (ESM), Express (`@nestjs/platform-express`) | Completed |
| Validation | Zod 4.6.7 (Standard Schema, `@Body({ schema })`) | Completed |
| Database | PostgreSQL trên Supabase (kết nối SSL, RLS bật) | Completed |
| ORM | Prisma 7.10.1 + `@prisma/adapter-pg`; truy vấn công khai dùng `relationLoadStrategy: "join"` (preview `relationJoins`) để gộp quan hệ vào một câu SQL | Completed |
| Authentication | `@nestjs/jwt` 12.0.5 (access token), refresh token dạng opaque trong cookie HttpOnly, `@node-rs/argon2` 2.2.2 | In Progress |
| Rate limiting | `@nestjs/throttler` 6.8.0 (lưu trong bộ nhớ tiến trình) | Completed |
| API docs | `@nestjs/swagger` 12.1.3 (tắt ở production) | Completed |
| Package manager | pnpm 9.0.0 | Completed |
| Monorepo | Turborepo ^2.0 + pnpm workspaces | Completed |
| Ngôn ngữ | TypeScript ^6.0 (API), ^5.4 (web, admin) | Completed |
| Testing | Vitest ^4.1 (unit, e2e, contract, integration) | Completed |
| Lint / format | oxlint ^1.58 (type-aware), Prettier ^3.4 | Completed |
| Hosting | Vercel (Website `apps/web` + `dist/`, Admin `apps/admin`), Render Free (API, Node 22.14), Supabase Free (PostgreSQL 17 + Storage) | In Progress |
| CI/CD | GitHub Actions (CI, CodeQL, smoke test); Vercel và Render auto deploy | In Progress |

> Node.js 22 ở mọi nơi: máy phát triển và CI 22.14.0, Render `NODE_VERSION=22.14.0`, Vercel `engines.node: 22.x`.

---

## 06. System Architecture

<p align="center">
  <img src="docs/architecture/system-architecture.svg" alt="Kiến trúc hệ thống" width="100%">
</p>

| Thành phần | Trách nhiệm | Giao tiếp | Trạng thái |
|---|---|---|---|
| Public Website (`dist/`) | Hiển thị tin, dự án, trang quận; nhận form tư vấn | `fetch` tới `/api/v1` (timeout 10 giây; API lỗi hoặc chậm thì giữ dữ liệu tĩnh, API trả lời thì chỉ hiện dữ liệu API) | Completed |
| Member Dashboard (`apps/web`) | Đăng ký, đăng nhập, hồ sơ, bảo mật, đăng và quản lý tin | Gọi `/api/v1/auth`, `/api/v1/auth/phone`, `/api/v1/me`, `/api/v1/me/listings`, `/api/v1/geocoding`; bản đồ Leaflet + ô bản đồ OpenStreetMap | In Progress |
| Admin Dashboard (`apps/admin`) | Duyệt tin, CRM, lịch hẹn, giao dịch, nội dung, báo cáo vi phạm, thông báo, cài đặt, nhân sự | Gọi `/api/v1` cùng domain (phục vụ dưới `/admin/` qua project Website) | In Progress |
| Backend API (`apps/api`) | Quyền hạn, trạng thái tin, kiểm duyệt, lọc dữ liệu riêng tư | REST `/api/v1`; Prisma tới PostgreSQL | Completed / In Progress |
| Database | Lưu trữ toàn bộ dữ liệu nghiệp vụ | PostgreSQL (Supabase), SSL + CA riêng | Completed |
| Media Storage | Lưu ảnh tin đăng | Supabase Storage (bucket riêng tư), đọc qua URL ký 1 giờ; ảnh công khai đi qua `GET /api/v1/media/:id` (302) | In Progress |
| Hosting | Phục vụ giao diện, chuyển tiếp API | Vercel (Website + Admin, proxy `/api/v1` → Render kèm IP khách), Render Free (API) | In Progress |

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
│   │   ├── prisma/           schema.prisma và 15 migration SQL
│   │   ├── src/
│   │   │   ├── common/       Bộ lọc lỗi, request ID, che dữ liệu nhạy cảm trong log
│   │   │   ├── config/       Đọc và kiểm tra biến môi trường
│   │   │   ├── database/     PrismaService
│   │   │   ├── modules/      brokerage, content, crm, identity, organization, platform, real-estate
│   │   │   └── scripts/      Script nạp dữ liệu website (seed)
│   │   └── test/             Test e2e, contract, integration
│   ├── web/                  Next.js (khung)
│   └── admin/                React + Vite (Admin Dashboard, phục vụ dưới /admin/)
├── dist/                     Website tĩnh đang chạy
├── docs/
│   ├── architecture/         9 sơ đồ SVG + index.html
│   └── assets/               Banner README
├── infrastructure/
│   └── scripts/              backup.sh, restore.sh (sao lưu / khôi phục Supabase)
├── packages/                 api-client, config, contracts, ui, utils
├── tools/                    preview-server.mjs, architecture-docs.mjs, smoke-test.mjs
├── render.yaml               Blueprint Render (API)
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
| Bảng (model) | 24 |
| Khóa chính | 24: 21 khóa đơn, 3 khóa ghép (`user_roles`, `role_permissions`, `listing_revision_media`) |
| Khóa ngoại (quan hệ có `fields`) | 33 |
| Enum | 17 |
| Migration | 11, từ `identity_auth` đến `supabase_privilege_hardening` (tất cả đã áp dụng lên Supabase) |

| Nhóm | Bảng |
|---|---|
| Định danh & phân quyền | `users`, `profiles`, `sessions`, `email_verification_tokens`, `password_reset_tokens`, `otp_challenges` (đích nhận mã: số điện thoại hoặc email), `email_deliveries` (đếm email đã gửi theo hạn mức, không lưu người nhận), `roles`, `user_roles`, `permissions`, `role_permissions` |
| Bất động sản | `locations`, `categories`, `properties`, `listings`, `listing_revisions`, `listing_media`, `listing_revision_media`, `moderation_decisions` |
| Hiển thị website | `advisors`, `projects`, `listing_showcases`, `listing_district_placements` |
| CRM | `contacts`, `leads` |

Bảo vệ dữ liệu ở tầng database: backend chỉ kết nối Postgres trực tiếp; Row Level Security bật trên cả 33 bảng nghiệp vụ và `_prisma_migrations` (34/34, kiểm tra chỉ đọc ngày 2026-12-26); mọi quyền của `anon`, `authenticated`, `service_role` trên bảng, sequence, function (kể cả default privileges của `postgres`) bị thu hồi, nên Data API của Supabase không đọc, ghi được bảng nào, kể cả với khóa secret (kiểm tra lại 2026-12-18, sau migration `identity_email_otp`).

---

## 10. API Documentation

| Hạng mục | Nội dung |
|---|---|
| Base URL (local) | `http://127.0.0.1:4000/api/v1` |
| Versioning | Theo URI, mặc định `v1` (`enableVersioning`, `defaultVersion: '1'`) |
| Authentication | `Authorization: Bearer <access token>` (JWT, mặc định 15 phút); refresh token trong cookie HttpOnly, `SameSite=Lax`, `Path=/api/v1/auth` |
| Authorization | `@Public()` cho route công khai; `@Roles(...)` theo role; `@RequirePermissions(...)` theo quyền của role |
| Request ID | Header `x-request-id` (nhận từ client nếu hợp lệ, luôn trả về trong phản hồi) |
| Swagger | `/api/docs` khi `SWAGGER_ENABLED=true`; mặc định bật ở development, tắt ở production; không được chuyển tiếp qua domain Website (chỉ `/api/v1/*`) |
| Danh sách đầy đủ | 111 endpoint, sinh từ controller: [`docs/architecture/api-endpoints.svg`](docs/architecture/api-endpoints.svg) |

**Nhóm API**

| Nhóm | Endpoint | Truy cập |
|---|---|---|
| Danh mục công khai | `GET /categories`, `/locations`, `/listings`, `/listings/:slug`, `/projects`, `/projects/:slug`, `/collections/:collection`, `/districts/:district/listings` | Công khai |
| Lead | `POST /leads` | Công khai, giới hạn tần suất |
| Xác thực | `POST /auth/login` (`identifier` = email hoặc SĐT, `password`, `rememberMe`; vẫn nhận `email` kiểu cũ), `refresh`, `logout`, `logout-all`; `GET /auth/me`; `GET`, `DELETE /auth/sessions`. Luồng liên kết cũ: `POST /auth/register`, `verify-email`, `resend-verification`, `forgot-password`, `reset-password` (không còn gửi email liên kết) | Công khai hoặc cần đăng nhập |
| Cấu hình xác thực | `GET /auth/options` → `{ demoMode, emailCodeSignIn }` (giao diện ẩn / hiện luồng mã email lúc chạy) | Công khai |
| Xác minh minh họa (Business Demo) | `POST /me/verification/demo/email`, `/me/verification/demo/identity` (200, trả hồ sơ; lặp lại không đổi mốc thời gian); 404 `DEMO_MODE_DISABLED` khi `DEMO_MODE=false`. `PATCH /me/profile` không nhận các trường này (400) | Cần đăng nhập |
| Xác thực bằng email + mã OTP (kênh chính) | `POST /auth/email/register` (202; Demo: 201 + access token + cookie refresh; 409 `AUTH_ACCOUNT_EXISTS` kèm `field=email` / `field=phone`), `otp` (`REGISTER` / `LOGIN` / `RESET_PASSWORD`), `verify`, `login-otp`, `reset-password` | Công khai, giới hạn tần suất |
| Xác thực bằng số điện thoại | `POST /auth/phone/register`, `otp`, `verify`, `login`, `login-otp`, `reset-password` | Công khai |
| Hồ sơ của tôi | `GET`, `PATCH /me/profile` (họ tên; gỡ email cần mật khẩu); `POST /me/email/change/otp` (mật khẩu + email mới, mã gửi tới email mới), `/me/email/change` (nhập mã: email mới được gắn và đã xác minh, email cũ nhận thông báo); `POST /me/email/otp`, `/me/email/verify` (xác minh email cũ chưa xác minh); `POST /me/phone/otp`, `/me/phone`, `/me/password` (gửi email báo đổi mật khẩu), `/me/deletion-request` | Cần đăng nhập |
| Tin của thành viên | Demo: `POST /me/listings` và `…/submit` trả 403 `DEMO_VERIFICATION_REQUIRED` (`details`: `missing=email` / `missing=identity`) khi chưa đủ 2 bước minh họa. `POST`, `GET /me/listings`; `GET`, `PATCH /me/listings/:listingId`; `POST …/submit`, `…/archive`, `…/hide`, `…/unhide`, `…/renew`; `POST …/media` (multipart), `DELETE …/media/:mediaId` | Role `MEMBER` |
| Tìm địa chỉ | `GET /geocoding/search?q=`, `/geocoding/reverse?lat=&lng=` (proxy Nominatim, 1 request/giây, cache 24 giờ) | Role `MEMBER` |
| Ảnh công khai | `GET /media/:mediaId?size=large\|thumb` (302 tới URL ký, chỉ khi tin đang hiển thị) | Công khai |
| Kiểm duyệt | `GET /moderation/revisions`, `GET …/:revisionId`; `POST …/approve`, `…/reject`, `…/request-changes` | Quyền `real_estate.listings.moderate` |
| Lead / CRM | `GET /crm/leads` (Sales chỉ thấy lead được giao), `GET /crm/board` (Kanban), `POST /crm/leads`, `GET /crm/leads/:leadId`, `POST …/assign`, `…/status`, `…/activities` (ghi chú, cuộc gọi…), `…/appointments`, `…/deals`; `GET /crm/appointments`, `PATCH /crm/appointments/:appointmentId` (kết quả lịch hẹn); `GET /crm/deals`, `PATCH /crm/deals/:dealId`; `GET /crm/stats`, `GET /crm/staff` | Quyền `crm.leads.work` / `crm.leads.read` / `crm.leads.manage` / `crm.reports.read` |
| Nội dung | `GET /content/articles`, `/content/articles/:slug` (công khai); `GET`, `POST /admin/articles`, `GET`, `PATCH /admin/articles/:id`, `POST …/status` | Công khai / quyền `content.articles.manage` |
| Báo cáo vi phạm | `POST /listings/:slug/reports` (công khai, giới hạn tần suất, luôn 202); `GET /admin/abuse-reports`, `POST /admin/abuse-reports/:id/resolve` | Công khai / quyền `platform.abuse_reports.manage` |
| Thông báo | `GET /me/notifications`, `POST /me/notifications/read`; `GET`, `POST /admin/notifications` | Cần đăng nhập / quyền `platform.notifications.send` |
| Cài đặt, kiểm toán | `GET /settings/public`; `GET /admin/settings`, `PUT`, `DELETE /admin/settings/:key`; `GET /admin/audit-logs`; `GET /admin/overview` | Công khai / quyền `platform.settings.manage`, `platform.audit_logs.read` |
| Quản trị người dùng | `GET /identity/roles`; `GET /admin/users`, `/admin/users/:userId`; `POST /admin/users/staff`, `…/:userId/role`, `…/:userId/suspend`, `…/:userId/reactivate` | Quyền `identity.users.manage` + `identity.roles.assign` |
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
| `EMAIL_PROVIDER` | Không | `log` khi development, `none` khi production | `resend` gửi thật; `log` ghi mã OTP ra log server (bị cấm ở production); `none` từ chối gửi mã (503) |
| `RESEND_API_KEY` | Khi `EMAIL_PROVIDER=resend` | | Khóa Resend (`re_…`), chỉ đặt trong `apps/api/.env` trên máy chủ; không bao giờ ghi log |
| `EMAIL_FROM` / `EMAIL_FROM_NAME` | `EMAIL_FROM` khi `resend` | — / `Asteria Property` | Địa chỉ thuộc domain đã xác minh trên Resend; production chặn `@resend.dev` |
| `EMAIL_SUPPORT_ADDRESS` | Không | | In trong email và dùng làm Reply-To |
| `EMAIL_DAILY_LIMIT` / `EMAIL_MONTHLY_LIMIT` | Không | `90` / `2900` | Hạn mức tự giới hạn (dưới gói miễn phí Resend 100/ngày, 3.000/tháng); hết thì dừng gửi (503), không tự nâng gói |
| `SMS_PROVIDER` | Không | `log` khi development, `none` khi production | `log` ghi mã OTP ra log server (bị cấm ở production); `none` từ chối gửi OTP (503) cho tới khi có nhà cung cấp SMS |
| `MEDIA_STORAGE` | Không | `none` (phải khai báo rõ; không tự chọn kho lưu) | `supabase`: bucket riêng tư (cần `SUPABASE_URL`, `SUPABASE_SECRET_KEY`); `local`: thư mục `apps/api/.media` (cấm ở production); `none`: từ chối tải ảnh (503) |
| `SUPABASE_URL` / `SUPABASE_SECRET_KEY` | Khi `MEDIA_STORAGE=supabase` | | Secret key chỉ dùng phía server, không bao giờ gửi cho trình duyệt |
| `SUPABASE_STORAGE_BUCKET` | Không | `listing-media` | Bucket phải để chế độ riêng tư |
| `MEDIA_LOCAL_DIR` | Không | `.media` | Thư mục lưu ảnh khi `MEDIA_STORAGE=local` |
| `GEOCODING_PROVIDER` | Không | `nominatim` (`none` khi test) | `none` tắt tìm địa chỉ; thành viên vẫn chọn vị trí trên bản đồ |
| `NOMINATIM_URL` / `GEOCODING_USER_AGENT` | Không | `https://nominatim.openstreetmap.org` / tên ứng dụng chung | Nên đặt User-Agent nhận diện ứng dụng theo chính sách Nominatim |
| `CORS_ORIGINS` | Không | `http://localhost:3000,http://localhost:5173` khi development | Danh sách origin, phân cách bằng dấu phẩy; thêm `http://127.0.0.1:4173` để website tĩnh gọi được API |
| `SWAGGER_ENABLED` | Không | bật khi không phải production | |
| `TRUST_PROXY` | Không | `false` | Bật khi API chạy sau proxy (Render: `true`). Chỉ tin địa chỉ loopback / mạng riêng trong `X-Forwarded-For` |
| `PROXY_SHARED_SECRET` | Không | | ≥ 32 byte ngẫu nhiên, giống biến cùng tên của project Vercel `apps/web`. Middleware của Website gửi kèm IP khách; API chỉ dùng IP đó khi bí mật khớp (không có thì mọi khách qua Vercel dùng chung giới hạn tần suất) |
| `API_PORT` | Không | `PORT` hoặc `4000` | Render cấp cổng qua `PORT`; `API_PORT` đặt rõ thì được ưu tiên |
| `NODE_ENV` | Không | `development` | |

> `apps/api/.env.example` hiện chưa khớp với danh sách trên (còn tên biến cũ như `JWT_SECRET`). Hãy làm theo bảng này.

**Cấu hình gửi email OTP (Resend)**

1. Tạo tài khoản tại resend.com (gói miễn phí: 100 email/ngày, 3.000 email/tháng; không cần thẻ, không tự nâng gói).
2. *Domains → Add Domain*: thêm domain (nên dùng subdomain riêng, ví dụ `mail.ten-mien-cua-ban.vn`), tạo các bản ghi DNS (SPF, DKIM, MX cho return-path) mà Resend hiển thị tại nhà cung cấp tên miền, chờ trạng thái **Verified**. Chưa có domain thì chỉ thử được với `onboarding@resend.dev` và chỉ gửi tới email của chính chủ tài khoản Resend (production chặn địa chỉ này).
3. *API Keys → Create*: chọn quyền **Sending access**, giới hạn đúng domain trên.
4. Trên máy chạy API, ghi vào `apps/api/.env` (không commit, không dán khóa vào chat hay issue):
   `EMAIL_PROVIDER=resend`, `RESEND_API_KEY=re_…`, `EMAIL_FROM=no-reply@mail.ten-mien-cua-ban.vn`, tùy chọn `EMAIL_FROM_NAME`, `EMAIL_SUPPORT_ADDRESS`, `EMAIL_DAILY_LIMIT`, `EMAIL_MONTHLY_LIMIT`.
5. Khởi động lại API (migration `identity_email_otp` đã áp dụng ngày 2026-12-18). Log khởi động báo domain đã xác minh hay chưa (khóa chỉ có quyền gửi thì báo "không kiểm tra được").
6. Khóa bị lộ: thu hồi ngay trong *API Keys* và tạo khóa mới.

**3. Cơ sở dữ liệu: migration và dữ liệu mẫu**

```bash
cd apps/api
pnpm exec prisma migrate deploy        # áp dụng 15 migration (database mới); database đã có chỉ nhận migration còn thiếu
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
| Lint | API: `pnpm run lint` (oxlint type-aware, không dùng ESLint). Web: `pnpm --filter @realestate/web lint` (ESLint `next/core-web-vitals`) | Completed |
| Type checking | `pnpm run typecheck` | Completed |
| Unit test | `pnpm run test:unit` (các `*.spec.ts` cạnh mã nguồn) | Completed |
| E2E / contract test | `pnpm run test:e2e` (HTTP thật qua NestJS, port giả lập database; contract test chạy JS của website trong sandbox để đối chiếu dữ liệu) | Completed |
| Toàn bộ | `pnpm test`: API 72 file, 543 test được khai báo (gồm integration test tự bỏ qua khi không có `TEST_DATABASE_URL`); web 28 test. Lần chạy local ngày 2026-12-26 (Windows): API 467 đạt, 15 lỗi do quá thời gian khởi động e2e (`Hook timed out`, `ECONNRESET`), 61 bỏ qua; web 28/28 đạt. CI trên `main` (commit `be16471`) đạt cả 7 check | In Progress |
| Web (`apps/web`) | `pnpm lint` (ESLint 8 + `eslint-config-next` 15.5), `pnpm typecheck`, `pnpm test` (`node --test`, kiểm tra form), `pnpm build` (Next.js 15.5, React 19) | Completed |
| Admin (`apps/admin`) | `pnpm lint` (oxlint), `pnpm build` (`tsc` + Vite) | Completed |
| Kiểm thử trực tiếp trên Supabase | Script ngoài repo chạy với API thật: đăng ký, đăng nhập, mã email, quên mật khẩu, đổi email, chống dò tài khoản, mã dùng một lần dưới tải đồng thời, hạn mức email đồng thời, mất kết nối database (ngày 2026-12-18; email ở chế độ `log`, chưa gửi thật) | In Progress |
| Website (`dist/`) | Từ thư mục gốc: `pnpm test:website` (tọa độ bản đồ, quy tắc dữ liệu dự phòng, escape HTML, tin tức từ API, hotline từ Cài đặt, báo cáo tin; 28 test, đạt ngày 2026-12-26) | Completed |
| Integration test | `pnpm run test:integration` (cần PostgreSQL cục bộ và `TEST_DATABASE_URL`) | In Progress |
| Production build | `pnpm run build` | Completed |
| End-to-end trên trình duyệt | `pnpm test:website:browser`: Chrome headless mở 7 trang có bản đồ × 3 cỡ màn hình, yêu cầu 0 lỗi JS và có ghim (cần website chạy ở :4173); luồng thành viên chưa có test tự động | In Progress |
| Security testing | `pnpm audit --prod` (0 lỗ hổng ngày 2026-12-24), quét secret bằng gitleaks trong CI | In Progress |
| CI chạy các bước trên | `.github/workflows/ci.yml` | Completed |

> Khi đang chạy `pnpm run dev`, chạy test với `--maxWorkers=4` để tránh test `trust-proxy` bị quá thời gian.

---

## 13. Security Policy

Chính sách đầy đủ và cách báo cáo lỗ hổng: [`.github/SECURITY.md`](.github/SECURITY.md).

| Cơ chế | Đã triển khai | Dự kiến |
|---|---|---|
| Authentication | JWT access token ngắn hạn; refresh token opaque, lưu bản băm, xoay vòng mỗi lần làm mới; dùng lại token cũ thì thu hồi cả chuỗi phiên; khóa mật khẩu 15 phút sau 5 lần sai (email và SĐT); chỉ email / số **đã xác minh** mới là định danh đăng nhập và khôi phục | |
| Authorization | Guard toàn cục: AuthGuard → RolesGuard → PermissionsGuard; kiểm tra quyền sở hữu tin ở backend; không cho tự duyệt tin của mình | Giao diện quản lý role |
| Password hashing | Argon2 (`@node-rs/argon2`); so với hash giả khi email không tồn tại để chống dò tài khoản | |
| Input validation | Zod cho body, params, query | |
| Rate limiting | Theo IP: thông tin đăng nhập 10 lần/phút, refresh 30 lần/phút, form công khai 5 lần/10 phút; IP lấy từ `X-Forwarded-For` chỉ khi `TRUST_PROXY=true` và chỉ tin proxy loopback / mạng riêng; qua Vercel, IP khách do middleware gửi kèm `PROXY_SHARED_SECRET` (API chỉ tin khi bí mật khớp) | Lưu bộ đếm dùng chung (Redis) khi chạy nhiều instance |
| Secret management | Secret chỉ ở `.env` (bị `.gitignore` chặn); kiểm tra độ dài khóa JWT khi khởi động | GitHub Secrets / secret manager khi có CI/CD |
| Đăng ký, đổi email | Kích hoạt cần cả mã (email hoặc SMS) và mật khẩu đang chờ xác minh; đăng ký bằng email không bao giờ đánh dấu số điện thoại đã xác minh; email nằm chưa xác minh ở tài khoản khác chỉ được chuyển khi người đăng ký nhập đúng mã gửi tới email đó; số điện thoại không bao giờ bị gỡ khỏi tài khoản khác qua luồng email; đổi email cần mật khẩu + mã gửi tới email mới, email cũ nhận thông báo | |
| Email (Resend) | Khóa API chỉ ở biến môi trường, không ghi log; log chỉ có loại email và mã lỗi, không có địa chỉ người nhận hay mã OTP; email không chứa mật khẩu hay CCCD; dữ liệu động trong template được escape; hạn mức ngày/tháng chặn chi phí, giữ chỗ nguyên tử (khóa advisory trong database) nên gửi đồng thời không vượt; mã LOGIN / RESET_PASSWORD gửi nền để thời gian phản hồi và lỗi nhà cung cấp không lộ email có tài khoản; kiểm tra domain gửi khi khởi động | Webhook trả về (bounce / complaint) |
| Website XSS | Chuỗi từ API (tin do thành viên nhập) được escape trước khi ghép vào HTML; Content-Security-Policy (`apps/web/csp.mjs`, `apps/admin/vercel.json`) chạy Report-Only, vi phạm gửi về `POST /api/v1/security/csp-report` (ghi log, không lưu database) | Chuyển `CSP_MODE=enforce` sau khi log sạch; website tĩnh còn cần `unsafe-inline` cho script |
| OTP | Chỉ lưu HMAC (gắn với mục đích và đích nhận); hết hạn 5 phút; gửi lại sau 60 giây; tối đa 5 mã/giờ cho một email hoặc số, 10 mã/giờ cho một tài khoản, 30 mã/giờ cho một IP; 5 lượt nhập giữ nguyên tử trước khi so mã (chặn đoán song song); dùng một lần, mã mới vô hiệu mã cũ; không bao giờ trả mã trong phản hồi; không có mã bypass; production không bao giờ ghi mã ra log | Nhà cung cấp SMS thật |
| Data privacy | API công khai không trả thông tin liên hệ chủ nhà, địa chỉ đầy đủ, ghi chú nội bộ; vị trí công khai mặc định lệch 150–350 m (HMAC với khóa phía server, không tính ngược từ id tin); log được che chuỗi kết nối và mật khẩu; sự kiện bảo mật không chứa mật khẩu hay token | |
| File upload security | Ảnh tin đăng: giới hạn 10 MB/1 tệp, nhận diện định dạng từ nội dung (JPG/PNG/WebP), chặn ảnh quá lớn về điểm ảnh, mã hóa lại sang WebP và bỏ toàn bộ metadata (EXIF/GPS), key lưu trữ do server sinh, bucket riêng tư | Quét mã độc tệp tải lên |
| Audit logging | 18 loại sự kiện bảo mật (đăng ký, đăng nhập thành công / thất bại / bị khóa, OTP, dùng lại refresh token, đăng xuất, đổi / đặt lại mật khẩu, đổi số điện thoại…) ghi dạng JSON qua logger ứng dụng | Nhật ký kiểm toán lưu bất biến trong database (module `platform/audit-logs`) |
| Database protection | RLS bật trên 34/34 bảng (gồm `_prisma_migrations`, `email_deliveries`); thu hồi mọi quyền của `anon`, `authenticated`, `service_role` (Data API kiểm tra ngày 2026-12-18; quyền trên bảng kiểm tra lại ngày 2026-12-26: 0); SSL có xác minh CA; lỗi Prisma không lộ ra phản hồi; mất kết nối database trả 503 `SERVICE_UNAVAILABLE` | Tắt hoặc giới hạn Data API trong Dashboard; sao lưu định kỳ và thử khôi phục |
| Transport & headers | HTTPS do Vercel / Render; CORS theo danh sách origin (Website, Admin, API cùng domain nên trình duyệt không cần CORS); Swagger tắt ở production; HSTS, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`; API không gửi `X-Powered-By`, mặc định `Cache-Control: no-store` | Content-Security-Policy |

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
| Branch protection, Required CI checks | Completed: ruleset của `main` bắt buộc Pull Request, 7 check CI và CodeQL (chặn cảnh báo mức High trở lên); merge bằng "Create a merge commit" |

Chi tiết: [`.github/CONTRIBUTING.md`](.github/CONTRIBUTING.md).

---

## 15. Deployment & Infrastructure

<p align="center">
  <img src="docs/architecture/deployment-architecture.svg" alt="Kiến trúc triển khai" width="100%">
</p>

Kiến trúc: **Vercel (Website + Admin) → Render Free (API NestJS) → Supabase Free (PostgreSQL + Storage)**, CI bằng GitHub Actions, deploy tự động từ Git. Không dùng VPS. Đường dẫn và trạng thái thực tế: [Deployment Links](#deployment-links).

```
Trình duyệt ─HTTPS─▶ Vercel · project web (apps/web, một domain)
                     ├─ /             → dist/ (website tĩnh, chép vào public/ lúc build)
                     ├─ /dang-nhap, /tai-khoan… → Next.js 15
                     ├─ /admin/*      → Vercel · project admin (apps/admin, SPA)
                     └─ /api/v1/*     → Render Free · API NestJS ─SSL─▶ Supabase PostgreSQL + Storage
```

| Hạng mục | Hiện trạng | Trạng thái |
|---|---|---|
| Website (Vercel) | Project `asteria-web`, Root Directory `apps/web`; `vercel.json`: `node scripts/embed-static-site.mjs && next build` (nhúng `dist/`, dừng nếu trùng tên khác nội dung). Biến: `API_ORIGIN`, `ADMIN_ORIGIN`, `PROXY_SHARED_SECRET`, `PREVIEW_ALLOW_WRITES`, `CSP_MODE` (xem `apps/web/.env.example`). Bản Preview chỉ đọc: middleware chặn request ghi, trừ đăng nhập / làm mới phiên / đăng xuất. Đang chạy: [asteria-web-seven.vercel.app](https://asteria-web-seven.vercel.app/) | Completed |
| Admin (Vercel) | Project `asteria-admin`, Root Directory `apps/admin`; `vercel.json`: SPA dưới `/admin/` (gồm cả `/admin/` có dấu `/` cuối), `/api/v1/*` → Render, `X-Frame-Options: DENY`, `noindex`. Đang chạy: [asteria-admin.vercel.app/admin/](https://asteria-admin.vercel.app/admin/). Nhân viên nên truy cập qua `https://<domain-website>/admin/` để dùng chung phiên với Website | Completed |
| API (Render Free) | Service `asteria-api` (Blueprint `render.yaml`), vùng Singapore: build bằng pnpm 9.0.0 (`npx`), chỉ cài phần của API, heap 2048 MB riêng cho build; runtime heap 320 MB; start `node apps/api/dist/main.js`; health `/api/v1/health/live`; `autoDeployTrigger: checksPass`. Secret nhập trong Dashboard; CA Supabase là Secret File `/etc/secrets/supabase-ca.crt`. Đang chạy: [asteria-api-wyb5.onrender.com](https://asteria-api-wyb5.onrender.com/api/v1/health/ready) | Completed |
| Giới hạn Render Free | Ngủ sau 15 phút không có request, thức dậy ~1 phút; 0.1 CPU, 512 MB RAM; filesystem tạm; không cron; chặn cổng SMTP. Xử lý: ảnh lưu Supabase Storage, ảnh thu nhỏ trên trình duyệt trước khi tải lên, `sharp` một luồng, tin hết hạn tính lúc truy vấn. Không ping định kỳ để né chế độ ngủ: trước buổi demo mở `/api/v1/health/live` trước ~1 phút | In Progress |
| IP khách & giới hạn tần suất | Middleware Website gửi IP khách + `PROXY_SHARED_SECRET`; API chỉ tin khi khớp (so sánh thời gian hằng), gọi thẳng Render với header giả không có tác dụng | Completed |
| Cache | API mặc định `Cache-Control: no-store` (CDN của Vercel không lưu dữ liệu riêng tư); ảnh công khai tự đặt cache | Completed |
| Health check | `GET /api/v1/health/live` (tiến trình), `/health/ready` (có kiểm tra database) | Completed |
| Database migration | Không bao giờ chạy khi build / khởi động. Chạy tay từ máy chủ dự án, sau khi được duyệt: `apps/api/scripts/db-release.mjs precheck` → `backup` → `prisma migrate deploy` → `postcheck`. Production: 15/15 migration đã áp dụng | Completed |
| Backup / Restore | `infrastructure/scripts/backup.sh` (`pg_dump` 17 qua SSL verify-full, quyền 600, SHA-256, giữ 14 ngày, ngoài repo), `restore.sh` (cần `RESTORE_CONFIRM=yes-restore`, một transaction) | In Progress |
| Rollback | Vercel: Instant Rollback về deployment trước. Render: Manual Deploy commit trước / Rollback trong Dashboard. Database: khối "Rollback" ở đầu mỗi `migration.sql` hoặc `restore.sh` | In Progress |
| Smoke test | `tools/smoke-test.mjs`: trang tĩnh, trang Next, 404, `/api/docs` ẩn, API thức dậy, database, `no-store`, không có trường liên hệ chủ nhà, Admin qua `/admin` | Completed |
| Preview / Production | Nhánh và PR: Vercel Preview (có Deployment Protection; API dùng chung service Render production, Preview chỉ đọc). `main`: production (Business Demo), tự deploy sau khi merge | Completed |

```bash
# Trước mỗi migration (thư mục apps/api, máy chủ dự án, không cần Docker; chỉ sau khi được duyệt):
node --env-file=.env scripts/db-release.mjs precheck
node --env-file=.env scripts/db-release.mjs backup          # in đường dẫn manifest.json (ngoài repo)
pnpm exec prisma migrate deploy
node --env-file=.env scripts/db-release.mjs postcheck <manifest.json>
# Sau deploy:
node tools/smoke-test.mjs https://<domain>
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
| | Member Dashboard (`apps/web`), Admin Dashboard (`apps/admin`): đã deploy, chưa nghiệm thu end-to-end online | In Progress |
| 3. Backend | Xác thực, đăng tin, kiểm duyệt, lead; API cho website công khai | In Progress |
| | Media, content, phân công lead, nhân sự, hoa hồng, thông báo | Planned |
| 4. Testing | 543 test tự động cho API (unit + e2e + integration), 28 test web, 28 test website, smoke test sau deploy, kiểm tra bản đồ trên trình duyệt | In Progress |
| | Integration test với database thật trong CI, E2E trình duyệt, quét bảo mật | Planned |
| 5. Deploy | GitHub Actions (CI, CodeQL, smoke test), ruleset `main`, deploy Website + Admin (Vercel), API (Render), 15 migration lên Supabase | Completed |
| | Nghiệm thu end-to-end online, sao lưu định kỳ, giám sát | Planned |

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
