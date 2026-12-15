# Changelog

Lịch sử thay đổi của dự án, lập từ lịch sử Git. Định dạng theo [Keep a Changelog](https://keepachangelog.com/); dự án chưa gắn số phiên bản phát hành, nên các mục được nhóm theo nhánh và ngày.

## [Chưa phát hành] — nhánh `feature/phone-auth`

Tách từ `chore/repo-structure`; migration `identity_phone_otp` và `listing_media_location` chưa áp dụng lên Supabase.

### Thêm
- Đăng ký, xác minh và đăng nhập bằng số điện thoại (mật khẩu hoặc OTP SMS 6 số): mã chỉ lưu HMAC, hết hạn 5 phút, gửi lại sau 60 giây, tối đa 5 mã/giờ/số, sai 5 lần thì hủy mã; phản hồi giống nhau dù số có tài khoản hay không.
- Khóa đăng nhập bằng mật khẩu 15 phút sau 5 lần sai (OTP vẫn đăng nhập được); "Ghi nhớ đăng nhập" (không chọn: cookie phiên, tối đa 24 giờ).
- Quên mật khẩu qua OTP (thu hồi mọi phiên); hồ sơ của tôi: sửa họ tên / email, đổi số qua OTP, đổi mật khẩu (đăng xuất thiết bị khác), yêu cầu xóa tài khoản.
- Port `SmsSender`: `SMS_PROVIDER=log` chỉ khi phát triển, production mặc định `none` và từ chối gửi (fail closed).
- Migration `identity_phone_otp`: cột số điện thoại, khóa đăng nhập trên `users`; `deletion_requested_at` trên `profiles`; bảng `otp_challenges` (RLS, thu hồi quyền Data API).
- `apps/web`: trang `/dang-ky`, `/dang-nhap`, `/quen-mat-khau`, `/tai-khoan` (tổng quan, hồ sơ, bảo mật); proxy `/api/v1` tới API khi phát triển.
- Ảnh tin đăng: `POST /me/listings/:id/media` (JPG/PNG/WebP ≤ 10 MB, tối thiểu 600 × 400 px) chuyển sang WebP 2560 px + ảnh thu nhỏ 480 px, bỏ EXIF/GPS, bỏ ảnh trùng; `DELETE …/media/:mediaId`; thứ tự ảnh qua `mediaIds` khi sửa tin; gửi duyệt cần 3–20 ảnh và vị trí trên bản đồ.
- Port `MediaStorage`: Supabase Storage (bucket riêng tư, URL ký 1 giờ), `local` cho phát triển, `none` mặc định ở production; ảnh công khai qua `GET /media/:mediaId` chỉ khi tin đang hiển thị.
- Tìm địa chỉ: `GET /geocoding/search`, `/geocoding/reverse` (proxy OpenStreetMap Nominatim, 1 request/giây, cache 24 giờ, chỉ thành viên đăng nhập).
- Vị trí công khai chính xác hoặc gần đúng (mặc định; lệch cố định 150–350 m theo tin), tính khi duyệt.
- Tin hết hạn 30 ngày sau khi duyệt (trạng thái `EXPIRED` suy ra từ `expires_at`), gia hạn khi còn ≤ 3 ngày; trạng thái `HIDDEN` (ẩn / hiện lại không cần duyệt): `POST /me/listings/:id/hide`, `unhide`, `renew`.
- Migration `listing_media_location`: giá trị `HIDDEN`, cột `listings.expires_at`, `listing_revisions.location_visibility`, bảng `listing_media` và `listing_revision_media` (RLS, thu hồi quyền Data API).
- `apps/web`: trình đăng tin 5 bước `/tai-khoan/dang-tin` (bản đồ Leaflet với 4 cách chọn vị trí, tải ảnh có tiến độ, sắp xếp, ảnh bìa, xem trước) và trang `/tai-khoan/tin-dang` (lọc trạng thái, gửi duyệt, ẩn / hiện, gia hạn, lưu trữ).

### Thay đổi
- Email không còn bắt buộc với tài khoản đăng ký bằng số điện thoại; quên mật khẩu qua email chỉ gửi tới email đã xác minh.
- Tin công khai (danh sách, chi tiết, trang quận, bộ sưu tập, form tư vấn) bỏ qua tin đã hết hạn; tin website có sẵn (`expires_at` rỗng) không hết hạn.
- `GET /auth/me` trả thêm `phone`, `phoneVerifiedAt`, `deletionRequestedAt`; thông điệp `AUTH_INVALID_CREDENTIALS` đổi thành "Invalid login credentials".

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
