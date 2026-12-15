# Changelog

Lịch sử thay đổi của dự án, lập từ lịch sử Git. Định dạng theo [Keep a Changelog](https://keepachangelog.com/); dự án chưa gắn số phiên bản phát hành, nên các mục được nhóm theo nhánh và ngày.

## [Chưa phát hành] — nhánh `chore/repo-structure`

Tách từ `feature/catalog-categories`; chưa merge vào `main`.

### Thêm
- Tài liệu repository: `README.md`, `LICENSE` (độc quyền), `docs/COPYRIGHT.md`, `docs/NOTICE.md`, `docs/CHANGELOG.md`, `.github/CONTRIBUTING.md`, `.github/SECURITY.md`, `.github/CODEOWNERS`, banner `docs/assets/banner.svg`.
- 9 sơ đồ kiến trúc trong `docs/architecture/` và trang `index.html` gộp tất cả; sinh bằng `node tools/architecture-docs.mjs`, có đối chiếu tự động với controller, schema và thư mục module. (`515ea2c`, `cde5ccb`)

### Thay đổi
- Sắp xếp thư mục gốc: `docker-compose.yml` → `infrastructure/docker/`, `preview-server.mjs` → `tools/`, `tsconfig.base.json` → `packages/config/`, `.env.example` → `apps/api/`. (`61039ef`)
- Tệp Markdown nội bộ chỉ giữ trên máy; `.gitignore` chặn `*.md` trừ các tài liệu công khai. (`61039ef`)

## [Chưa phát hành] — nhánh `feature/catalog-categories`

Chưa merge vào `main`.

### Thêm
- API trang quận: `GET /districts/:district/listings` cho 4 trang Thảo Điền, Thủ Thiêm, Phú Mỹ Hưng, Quận 1; bảng `listing_district_placements`. (`7e9e58f`)
- API bộ sưu tập "Độc quyền Asteria": `GET /collections/:collection`; bảng `listing_showcases`. (`b4ef697`)
- API dự án cho trang chủ: `GET /projects`, `GET /projects/:slug`; bảng `projects`. (`56c85d3`)
- Website lấy danh sách tin từ API, giữ dữ liệu tĩnh khi API lỗi; bảng `advisors`. (`ffebb06`)
- 22 danh mục website kèm nhóm và mô tả. (`6e322ce`)
- Bản đồ gom nhóm điểm trùng nhau, bấm một lần là tách nhóm. (`431dc58`)
- Logo hình ngôi nhà và favicon. (`5baef0e`)

## 2026-12-10 — `main` (Pull Request #1)

### Thêm
- Mã nguồn backend NestJS: xác thực, phân quyền, tin đăng, kiểm duyệt. (`10896aa`)
- Module CRM leads cho form website và việc website gửi form về API. (`1c03439`, `5b9976d`)
- `.gitignore`, `tsconfig.base.json`, `pnpm-lock.yaml`. (`085b307`)

### Sửa
- Cấu hình production: tắt Swagger, lấy đúng IP client khi chạy sau proxy. (`ea70920`)

## 2026-11-24 → 2026-11-30 — `main`

### Thêm
- Website tĩnh: các trang, dữ liệu bất động sản, ảnh thẻ và mặt bằng dạng vector. (`19f4539` … `53917e4`)
