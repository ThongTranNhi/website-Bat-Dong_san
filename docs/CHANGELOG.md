# Changelog

Lịch sử thay đổi của dự án, lập từ lịch sử Git. Định dạng theo [Keep a Changelog](https://keepachangelog.com/); dự án chưa gắn số phiên bản phát hành, nên các mục được nhóm theo nhánh và ngày.

## [Chưa phát hành] — nhánh `feature/phone-auth`

Tách từ `chore/repo-structure`. Migration `identity_phone_otp` và `listing_media_location` đã áp dụng lên Supabase ngày 2026-12-17 (chạy tay trong SQL Editor, đánh dấu bằng `prisma migrate resolve`); `supabase_privilege_hardening` áp dụng cùng ngày bằng `prisma migrate deploy`. Hệ thống **chưa sẵn sàng cho production** (xem mục "Còn lại" trong `README.md`).

### Bảo mật (Phase 1.1)
- Migration `supabase_privilege_hardening`: bật RLS cho `_prisma_migrations` (trước đó tắt và `anon`/`authenticated` có toàn quyền qua Data API); thu hồi mọi quyền trên bảng, sequence, function của schema `public` từ `anon`, `authenticated`, `service_role`; bỏ default privileges của role `postgres` cho ba role này. Kiểm tra lại: 0 quyền ngoài chủ sở hữu, RLS 25/25 bảng; đọc/ghi bằng `SET ROLE` và qua Data API bằng cả khóa publishable lẫn secret đều bị từ chối (42501).
- OTP: mỗi lần nhập mã giữ một lượt nguyên tử (`attempts < 5`) trước khi so mã, nên nhiều request song song không thử được quá 5 mã cho một lần gửi (trước đây có thể vượt giới hạn).
- Chiếm tài khoản khi đăng ký bằng số điện thoại: trước đây người khác có thể đăng ký đè số chưa xác minh bằng mật khẩu của họ, rồi khi chủ số nhập mã OTP thì tài khoản được kích hoạt với mật khẩu đó. Nay `POST /auth/phone/verify` cần thêm `password` (đúng mật khẩu đang chờ xác minh, sai trả 401 `AUTH_INVALID_CREDENTIALS`) và chỉ kích hoạt bằng một câu UPDATE có điều kiện mật khẩu không đổi; `apps/web` gửi kèm mật khẩu vừa nhập. Đăng ký đè gặp lỗi trùng email không còn sửa hồ sơ của tài khoản đã kích hoạt.
- Stored XSS trên website: tiêu đề, mô tả, địa chỉ… của tin từ API được escape trước khi ghép vào HTML (thẻ tin và popup bản đồ ở trang danh mục, trang quận; mô tả, tiện ích, ảnh ở trang chi tiết). Popup chi tiết vẫn gán bằng `textContent`.
- Vị trí gần đúng: độ lệch ghim nay là HMAC với khóa bí mật phía server; trước đây là sha256 của id tin (id lộ qua đường dẫn ảnh) nên tính ngược được vị trí thật.
- `SMS_PROVIDER=log` bị bỏ qua khi `NODE_ENV=production` ngay cả nếu cấu hình lọt qua bước kiểm tra biến môi trường: production không bao giờ ghi mã OTP ra log.

### Sửa lỗi (Phase 1.1)
- Bản đồ: lỗi `Invalid LatLng (NaN, NaN)` trên di động. Nguyên nhân: hiệu ứng bay tới khung bản đồ chạy khi khung đang ẩn (kích thước 0 × 0), Leaflet chia cho kích thước bản đồ nên ra NaN. Nay chỉ căn khung khi bản đồ hiển thị (hoãn tới khi mở), không đặt ghim với tọa độ không hợp lệ (bỏ qua và ghi cảnh báo, không dùng tọa độ giả).
- Trang danh mục: bản đồ cao 0 px ở màn hình ≤ 1024 px.
- Website: API trả lời thành công nhưng 0 tin thì không còn quay về dữ liệu tĩnh (trước đây tin đã ẩn / hết hạn / đã bán có thể hiện lại); trang chủ ẩn thẻ dự án / tin "Độc quyền" không còn trên API. Dữ liệu tĩnh chỉ dùng khi API lỗi hoặc chậm.

### Hiệu năng (Phase 1.1)
- Bật `relationJoins` của Prisma cho các truy vấn công khai (danh sách tin, chi tiết, trang quận, bộ sưu tập, dự án): danh sách 50 tin giảm từ 8 câu SQL tuần tự xuống 2 câu song song, ~640 ms → ~380 ms qua mạng tới Supabase Tokyo; kết quả giống hệt trước (so sánh 13 endpoint).

### Kiểm thử (Phase 1.1)
- `tests/website/`: regression cho tọa độ bản đồ, quy tắc dữ liệu dự phòng và escape HTML (`pnpm test:website`), kiểm tra trên trình duyệt thật 7 trang × 3 cỡ màn hình (`pnpm test:website:browser`).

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
- Kết nối thật với Supabase: tạo bucket riêng tư `listing-media` (chỉ `image/webp`, ≤ 10 MB); đã nghiệm thu đăng ký, đăng nhập, sửa hồ sơ, đăng tin và tải ảnh trên database thật, dữ liệu còn nguyên sau khi khởi động lại API; 57/57 endpoint trả đúng mã.
- `MEDIA_STORAGE` không còn mặc định `local` khi phát triển: phải khai báo rõ, thiếu thì tải ảnh báo 503.
- Tìm địa chỉ: nếu không có kết quả thì thử lại bản bỏ số nhà, phường/quận đánh số và dấu; ưu tiên kết quả trong TP.HCM.
- Website `dist/`: nút Đăng nhập / Đăng ký trên header mở `/dang-nhap`, `/dang-ky` của `apps/web`; thời gian chờ API tăng từ 4 lên 10 giây.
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
