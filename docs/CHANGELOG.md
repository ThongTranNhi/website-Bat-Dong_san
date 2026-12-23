# Changelog

Lịch sử thay đổi của dự án, lập từ lịch sử Git. Định dạng theo [Keep a Changelog](https://keepachangelog.com/); dự án chưa gắn số phiên bản phát hành, nên các mục được nhóm theo nhánh và ngày.

## [Chưa phát hành] — nhánh `feature/report-hotline-csp` (2026-12-24)

Hoàn thiện ba chức năng nghiệp vụ còn thiếu theo phê duyệt của chủ dự án; chỉ đổi frontend trong phạm vi ba chức năng này, không thiết kế lại giao diện.

### Thêm
- Website: nút “Báo cáo tin này” trong popup chi tiết của trang danh mục (`dist/listing-report.js`), chỉ hiện với tin lấy từ API; chọn lý do (khớp API), mô tả tùy chọn, honeypot; gửi `POST /api/v1/listings/:slug/reports`, báo cáo hiện ở Admin → Báo cáo vi phạm.
- Website: hotline (menu di động, footer, thông báo lỗi form tư vấn) đọc `company.hotline` từ `GET /api/v1/settings/public` (`dist/site-settings.js`); API lỗi, chậm hoặc giá trị không hợp lệ thì giữ số tĩnh.
- Content-Security-Policy ở chế độ Report-Only: Website (`apps/web/csp.mjs`, `CSP_MODE=report-only|enforce|off`), Admin (`apps/admin/vercel.json`). Kiểm tra bằng Chrome headless trên bản build production: 10 trang, 21 trường hợp bản đồ, 0 vi phạm, 0 lỗi JavaScript.
- API: `POST /api/v1/security/csp-report` nhận báo cáo CSP (`application/csp-report`, `application/reports+json`, tối đa 16 KB), ghi log cảnh báo đã bỏ query string; không lưu database.
- Smoke test sau deploy kiểm tra header CSP và `/settings/public` (phát hiện migration chưa áp dụng).
- `apps/api/scripts/db-release.mjs` (chỉ đọc, không cần Docker): `precheck` trạng thái database trước migration, `backup` toàn bộ bảng trong một snapshot (JSON + md5, ra `~/asteria-backups`), `postcheck` sau migration (dữ liệu cũ giữ nguyên, RLS, quyền).

### Bảo mật (rà soát Code Scanning PR #11)
- Các bản sửa chung đã đưa vào `chore/deployment` (xem mục bên dưới); nhánh này nhận lại qua merge.
- Chỉ có ở nhánh này: test CSP so khớp nguyên từng nguồn (thay regex / chuỗi con); ruleset `main` thêm luật `code_scanning` chặn merge khi còn cảnh báo CodeQL High / Critical; `app.js?v=68` (nội dung khác bản `v=67` của `chore/deployment`).

## [Chưa phát hành] — nhánh `chore/deployment`: chuyển sang Vercel + Render (2026-12-24)

Chủ dự án chốt kiến trúc triển khai: Website và Admin trên Vercel, API NestJS trên Render Free, Supabase Free cho PostgreSQL và Storage; VPS không dùng cho Asteria. Chưa tạo project / service thật, chưa deploy.

### Thêm
- `render.yaml` (Blueprint): service `asteria-api` gói Free, vùng Singapore, build bằng pnpm 9.0.0 chỉ cho API, start `node apps/api/dist/main.js`, health `/api/v1/health/live`, `autoDeployTrigger: checksPass`, `buildFilter`; secret khai báo `sync: false`. Không chạy migration khi build / khởi động.
- `apps/web/vercel.json` + `scripts/embed-static-site.mjs`: nhúng website tĩnh `dist/` vào project Next lúc build (không đổi nội dung, dừng nếu trùng tên khác nội dung); `/` → `index.html`; `/admin/*` → project Admin (`ADMIN_ORIGIN`) để dùng chung domain và phiên đăng nhập; header bảo mật trong `next.config.mjs`.
- `apps/admin/vercel.json`: SPA dưới `/admin/`, `X-Frame-Options: DENY`, `noindex`, asset cache lâu.
- Middleware `apps/web`: chuyển `/api/v1/*` tới Render kèm IP khách và `PROXY_SHARED_SECRET`; API chỉ tin IP khi bí mật khớp (giới hạn tần suất theo từng khách thay vì theo IP máy chủ Vercel). Đường dẫn tải ảnh đi qua rewrite thường (middleware Vercel giới hạn body 4.5 MB).
- API: đọc cổng từ `PORT` khi không có `API_PORT`; `Cache-Control: no-store` mặc định; tắt `X-Powered-By`; `sharp` một luồng, không cache (512 MB RAM).
- Web: ảnh lớn được thu nhỏ trên trình duyệt (cạnh dài 2560 px, ~3.5 MB) trước khi tải lên.
- GitHub Actions: CI tách job API (unit, e2e) / web (build như Vercel) / admin / website / audit / gitleaks; `codeql.yml` (SAST); `smoke.yml` + `tools/smoke-test.mjs` sau mỗi deployment Vercel. Bản Preview của Vercel chỉ đọc: middleware website và client Admin chặn request ghi (trừ đăng nhập / làm mới phiên / đăng xuất), mở bằng `PREVIEW_ALLOW_WRITES=true`; CodeQL chạy cả khi push nhánh tính năng.

### Bảo mật (rà soát Code Scanning PR #11 / #12)
- Website tĩnh: sửa DOM XSS ở trang danh mục (`?cat=` / `?group=` không còn ghép vào HTML; tra cứu cấu hình bằng `hasOwnProperty`, breadcrumb và danh sách chọn dựng bằng DOM) và ở thông báo form tư vấn (`textContent`). Giao diện không đổi.
- Web: `safeNextPath` chặn open redirect qua ký tự điều khiển (TAB, xuống dòng), dấu `\` và đường dẫn bị chuẩn hóa thành `//host`.
- API: lưu ảnh cục bộ kiểm tra khóa nằm trong thư mục gốc (chống path traversal); `applyContentPatch` chỉ chép các trường trong danh sách cho phép (chống prototype pollution); hàm lọc HTML khi nhập dữ liệu website dùng chung (`html-text.ts`), bỏ thẻ lặp đến khi ổn định và giải mã `&amp;` một lần.
- `embed-static-site.mjs`: ghi tệp bằng cờ `wx` (không có khoảng hở kiểm tra – ghi), bỏ qua symlink.
- CodeQL quét cả `dist/` ở gốc (trước đây bị `**/dist/**` loại trừ); luật chặn merge theo Code Scanning nằm trong ruleset của PR #11.

### Gỡ bỏ
- Cấu hình VPS: Dockerfile, `docker-compose.yml`, Nginx, Cloudflare Tunnel, `deploy.sh`, `rollback.sh`, `.dockerignore` (còn trong lịch sử Git, commit `70fa893`). `backup.sh` / `restore.sh` giữ lại, chạy từ máy chủ dự án.

## [Chưa phát hành] — nhánh `chore/deployment` (2026-12-24, phương án VPS — đã thay thế)

Tách từ `feature/crm-pipeline`. Phương án Cloudflare Tunnel + VPS bên dưới đã được thay bằng Vercel + Render (mục trên); các bản sửa bảo mật dependency vẫn giữ nguyên.

### Thêm
- Docker: `api.Dockerfile` (target `runtime` và `migrate`), `web.Dockerfile` (Next.js standalone), `edge.Dockerfile` (Nginx không root phục vụ `dist/` và admin); `.dockerignore` loại `.env`, chứng chỉ, khóa, bản sao lưu.
- `docker-compose.yml`: `api`, `web`, `edge` (chỉ `127.0.0.1:8080`), `cloudflared` (Cloudflare Tunnel bằng token), `migrate` (profile riêng). `read_only`, `cap_drop: ALL`, `no-new-privileges`, giới hạn RAM, xoay vòng log.
- Nginx: `/healthz`, IP thật từ `CF-Connecting-IP` (chỉ tin mạng riêng), security headers, log JSON không có query string, chặn dotfile và `/api/docs`.
- `infrastructure/scripts`: `deploy.sh` (tag image theo commit, chờ healthy, tự rollback), `rollback.sh`, `backup.sh` (`pg_dump` SSL verify-full, quyền 600, SHA-256, giữ 14 ngày), `restore.sh` (cần xác nhận rõ, một transaction).
- `infrastructure/env/*.example`: chỉ tên biến, không có giá trị secret.
- GitHub Actions `ci.yml` (`permissions: contents: read`, không deploy): gitleaks, lint, typecheck, test, build, `pnpm audit --prod` (chặn mức high), build Docker, `nginx -t`, kiểm tra image không chứa secret, `docker compose config`.

### Bảo mật
- Next.js 14.2.35 → 15.5.31 (lỗ hổng mức critical), React 19.2; react-router-dom 6 → 7.18 (admin); ép phiên bản đã vá cho `postcss`, `effect`, `mysql2` (phụ thuộc gián tiếp). `pnpm audit --prod`: 36 lỗ hổng (3 critical) → 0.

## [Chưa phát hành] — nhánh `feature/crm-pipeline` (2026-12-24)

Tách từ `main` (`eed7062`). Hai migration mới **chưa áp dụng** lên Supabase: đã chạy thử trong transaction rồi ROLLBACK trên database thật (áp dụng được, RLS bật trên 8 bảng mới, không cấp quyền cho `anon` / `authenticated` / `service_role`, mọi ràng buộc CHECK chặn dữ liệu sai, số hàng dữ liệu cũ không đổi).

### Thêm
- Migration `20261224090000_crm_pipeline`: cột phân công / trạng thái cho `leads` (đều nullable), bảng `lead_activities`, `appointments`, `deals`; quyền `crm.leads.work` (Sales), `crm.leads.manage`, `crm.reports.read` (Trưởng nhóm, Admin).
- Migration `20261224100000_platform_operations`: bảng `articles`, `abuse_reports`, `notifications`, `app_settings`, `audit_logs`; quyền nội dung, vận hành, kiểm toán cho Admin; Admin được gán role (`identity.roles.assign`).
- CRM: phân công Sales, Kanban, chuyển trạng thái có kiểm tra, lịch sử chăm sóc, ghi chú tư vấn, lịch hẹn xem nhà và kết quả, giao dịch (đặt cọc, hoa hồng ≤ giá thỏa thuận), thống kê. Sales chỉ thấy lead được giao.
- Nội dung website: bài viết nháp → xuất bản → lưu trữ; trang tin tức `dist/news.html` hiển thị bài đã xuất bản (escape HTML, giữ dữ liệu tĩnh khi API lỗi).
- Báo cáo vi phạm tin đăng (API công khai, giới hạn tần suất, honeypot, chống gửi trùng), thông báo trong ứng dụng (thành viên nhận thông báo khi tin được duyệt / từ chối / yêu cầu sửa), cài đặt hệ thống, nhật ký kiểm toán trong database.
- Nhân sự: tạo tài khoản nhân viên, đổi role (chỉ gán role thấp hơn mình, khóa hàng khi đổi, thu hồi phiên, ghi kiểm toán).
- `apps/admin`: các trang Lead (danh sách + Kanban), chi tiết lead, Lịch hẹn, Giao dịch, Thống kê CRM, Bài viết, Báo cáo vi phạm, Thông báo, Cài đặt, Nhân sự & phân quyền; menu theo quyền. Bỏ các trang "Chưa triển khai".
- `apps/web`: trang `/tai-khoan/thong-bao`.

## [Chưa phát hành] — nhánh `feature/demo-auth-verification`

Business Demo (MVP trình diễn nghiệp vụ). Migration `20261220090000_identity_demo_verification` (thêm 3 cột nullable vào `users`, nới ràng buộc `users_verified_when_active_chk` để nhận tài khoản Demo) **đã áp dụng** lên Supabase ngày 2026-12-23 bằng `prisma migrate deploy` (chủ dự án duyệt), sau khi sao lưu logic 26 bảng (3.244 hàng, đối chiếu khớp với database ngay trước khi áp dụng) và chạy thử trong transaction rồi ROLLBACK. Sau khi áp dụng: 3 tài khoản cũ giữ nguyên mọi cột, RLS 26/26, không có quyền cho `anon` / `authenticated` / `service_role`.

Nghiệm thu trực tiếp (web + API + Supabase DB và Storage thật, `DEMO_MODE=true`): đăng ký 1 bước, trùng email / số, đăng nhập, ghi nhớ, làm mới và phát hiện dùng lại refresh token, đăng xuất, đổi họ tên và mật khẩu, xác minh minh họa 0/2 → 2/2, chặn đăng tin ở backend, đăng bán nhà / đất / căn hộ và cho thuê nhà / căn hộ có ảnh (WebP trên Storage, chọn ảnh đại diện, sắp xếp, xóa), tìm địa chỉ và ghim bản đồ, lưu và khôi phục nháp, gửi duyệt, không tự duyệt, không sửa tin người khác; trạng thái giữ nguyên sau khởi động lại; `DEMO_MODE=false` tắt endpoint minh họa. Giao diện kiểm tra ở 390 / 820 / 1440 px: không tràn ngang, không lỗi JavaScript, không hiện luồng mã email.

### Thêm
- `DEMO_MODE` (mặc định `false`). Khi bật: `POST /auth/email/register` tạo tài khoản dùng được ngay (201 + phiên, "ghi nhớ đăng nhập"), không gửi mã, không đánh dấu email / số đã xác minh; email trùng tài khoản khác → 409 `field=email`, số trùng → 409 `field=phone`; gửi form hai lần chỉ tạo một tài khoản. Đăng nhập bằng email + mật khẩu cho tài khoản tạo trong Demo.
- Xác minh **minh họa**: `POST /me/verification/demo/email`, `/me/verification/demo/identity` — lưu theo tài khoản trong database, không gửi email, không thu giấy tờ; tắt (404) khi `DEMO_MODE=false`.
- `DemoVerificationGuard` + `@RequireDemoVerification()`: tạo tin và gửi duyệt cần đủ 2 bước (403 `DEMO_VERIFICATION_REQUIRED`), kiểm tra ở backend nên không bỏ qua được qua API.
- `GET /auth/options`; `GET /auth/me` thêm `status`, `createdAt`, `demoEmailVerifiedAt`, `demoIdentityVerifiedAt`.
- Web: đăng ký 1 bước (Demo), ẩn tab "Mã qua email" và "Quên mật khẩu?" khi không có nhà cung cấp email; header Đăng nhập / Đăng ký / Đăng tin và menu tài khoản; menu tài khoản mới (sidebar desktop, thu gọn trên mobile) gồm "Tin nháp"; trang `/tai-khoan/xac-minh`; màn hình "Hoàn thiện xác minh tài khoản" thay cho trình đăng tin khi chưa đủ 2 bước; tổng quan có số tin theo trạng thái.

### Thay đổi
- Tắt `DEMO_MODE` sau khi đã dùng: tài khoản tạo trong Demo (email chưa xác minh thật) không đăng nhập bằng email được nữa — trạng thái Demo không thay cho xác minh thật.

## [Chưa phát hành] — nhánh `feature/email-otp-auth`

Tách từ `feature/phone-auth` (`7d8ffe4`). Migration `20261218090000_identity_email_otp` **đã áp dụng** lên Supabase ngày 2026-12-18 bằng `prisma migrate deploy` (chủ dự án duyệt), sau khi sao lưu logic toàn bộ 25 bảng (đã thử khôi phục vào bảng tạm: khớp số hàng và md5) và chạy thử migration trong transaction rồi ROLLBACK. Số hàng dữ liệu không đổi. Chưa thử gửi email thật: cần khóa Resend và domain gửi đã xác minh.

### Phase 2: tích hợp và nghiệm thu
- Định danh đăng nhập và khôi phục chỉ là email / số **đã xác minh**: email / số chưa xác minh của tài khoản đã kích hoạt xử lý như không tồn tại (cùng 401).
- Không sửa tài khoản khác khi chưa chứng minh sở hữu: bước 1 đăng ký không gỡ gì khỏi tài khoản khác; email nằm chưa xác minh ở tài khoản khác chỉ được chuyển sang khi người đăng ký nhập đúng mã gửi tới email đó (cùng transaction với kích hoạt); số điện thoại không bao giờ bị gỡ qua luồng email (báo trùng `field=phone`).
- Đổi / thêm email trong hồ sơ: `POST /me/email/change/otp` (mật khẩu hiện tại + email mới) và `POST /me/email/change` (mã nhận ở email mới). `PATCH /me/profile` không còn gắn email mới (400 `PROFILE_EMAIL_CHANGE_NEEDS_CODE`). Sửa lỗi: trước đây đổi email ở tài khoản chỉ có email đã xác minh vi phạm ràng buộc `users_verified_when_active_chk` (500).
- Mã gửi cho tài khoản khác không bị tiêu thụ khi bị nhập nhầm ở tài khoản này (`forUserId`).
- Mã LOGIN / RESET_PASSWORD gửi qua email ở nền: phản hồi, thời gian và lỗi nhà cung cấp / hết hạn mức giống nhau giữa email có và không có tài khoản. Tắt API thì chờ các email đang gửi xong.
- Hạn mức email giữ chỗ nguyên tử (khóa advisory theo transaction): gửi đồng thời, kể cả nhiều instance, không vượt hạn mức. Đã thử trên Supabase: 10 lượt đồng thời, hạn mức 3 → đúng 3.
- Mất kết nối database (Prisma P1001, P1002, P1008, P1017, P2024, lỗi khởi tạo) trả 503 `SERVICE_UNAVAILABLE` thay vì 500.
- Production không miễn giới hạn OTP theo IP cho địa chỉ loopback; cảnh báo khi production chạy với `TRUST_PROXY=false`; Nginx ghi đè `X-Forwarded-For` bằng IP kết nối.
- `apps/web`: ESLint (`eslint@8.57.1`, `eslint-config-next@14.2.35`, cấu hình `next/core-web-vitals`), sửa cảnh báo `react-hooks/exhaustive-deps` ở bản đồ chọn vị trí (giữ nguyên hành vi); test form bằng `node --test`; hồ sơ có mục "Đổi email / Thêm email" hai bước.
- Sửa race khi yêu cầu mã đồng thời: trước đây 5 request song song cùng email đều vượt qua thời gian chờ và tạo 5 mã còn hiệu lực (phát hiện khi chạy thử trên Supabase). Nay kiểm tra thời gian chờ và tạo mã nguyên tử theo đích (khóa advisory theo transaction).
- Đăng nhập thất bại trả lời sau ít nhất 600 ms (`auth.lockout.failureFloorMs`): trước đây sai mật khẩu (~280 ms, phải ghi bộ đếm) chậm hơn rõ so với email không tồn tại (~100 ms).
- Sửa theo Code Review: (1) số điện thoại nằm chưa xác minh ở tài khoản khác không còn chặn người đăng ký bằng email (trước đây ai cũng có thể điền số của người khác để chặn vĩnh viễn chủ số); tài khoản mới tạo chưa gắn số, tài khoản kia giữ nguyên. (2) Đăng nhập bằng số với tài khoản chờ xác minh báo `AUTH_PHONE_NOT_VERIFIED` khi có SMS, thay vì hướng sang email chưa kiểm chứng. (3) Mã đổi sang email khác gửi nền: thời gian / lỗi không lộ email đã thuộc tài khoản khác; xác minh email của chính mình vẫn báo lỗi gửi ngay. (4) Chỉ khóa đăng nhập sau 5 lần sai khi tài khoản còn kênh nhận mã đang bật, để người lạ không chặn hẳn được chủ tài khoản khi email / SMS tắt.
- Phạm vi Business Demo / MVP (2026-12-20): không eKYC, OCR, nhận diện khuôn mặt hay thu thập CCCD; mục "Xác minh danh tính" chỉ là giao diện minh họa, không bao giờ đánh dấu đã xác minh. Tổng quan tài khoản hiển thị "Xác minh email" theo trạng thái xác minh thật.
- Code Review lần 2: mã mới chỉ vô hiệu mã cũ của cùng tài khoản, luồng đã đăng nhập chỉ so với mã của chính mình (người khác yêu cầu mã tới email chưa xác minh của bạn không còn chặn được bạn xác minh); số nằm ở một tài khoản chờ khác cũng không chặn người đăng ký; tắt API thì chờ email OTP đang gửi nền xong rồi mới đóng kết nối database.
- Chốt phạm vi xác thực cho bản demo: không SMS thật. Web ẩn các thao tác cần mã SMS (đổi / xác minh số điện thoại) sau cờ `NEXT_PUBLIC_SMS_ENABLED` (mặc định tắt, có `apps/web/.env.example`); hồ sơ chỉ hiển thị số liên hệ. API giữ nguyên.
- Docker compose: bỏ ánh xạ cổng 5432 (PostgreSQL) và 6379 (Redis) ra máy chủ; chỉ Nginx mở 80/443.
- Dữ liệu kiểm thử Phase 2 (19 tài khoản thử cùng sessions, profiles, user_roles, otp_challenges và 3 dòng `email_deliveries` thử hạn mức) đã xóa trong một transaction sau khi chủ dự án duyệt; số dòng mọi bảng trở về đúng như ngay sau migration.
- Test: 61 file, 468 test API; 6 test web.

### Thêm
- Xác thực chính bằng email + mã OTP 6 số gửi qua Resend. Các endpoint: `POST /auth/email/register` (họ tên, email, số điện thoại, mật khẩu, xác nhận, đồng ý điều khoản), `/auth/email/otp` (REGISTER / LOGIN / RESET_PASSWORD), `/auth/email/verify`, `/auth/email/login-otp`, `/auth/email/reset-password`.
- Tài khoản cũ xác minh email trong hồ sơ: `POST /me/email/otp`, `/me/email/verify`.
- `POST /auth/login` nhận `identifier` (email hoặc số điện thoại) và `rememberMe`, và khóa 15 phút sau 5 lần sai như luồng SĐT. Body cũ `{ email, password }` vẫn dùng được, vẫn tạo phiên lâu dài.
- Nhà cung cấp `ResendEmailSender`: gọi REST API bằng `fetch` có sẵn (không thêm thư viện); lỗi được đổi thành 503 `EMAIL_DELIVERY_FAILED` hoặc `EMAIL_QUOTA_EXCEEDED`; khi khởi động kiểm tra domain gửi đã xác minh.
- Hạn mức tự giới hạn `EMAIL_DAILY_LIMIT` / `EMAIL_MONTHLY_LIMIT` (mặc định 90 / 2.900, dưới gói miễn phí Resend), đếm qua bảng `email_deliveries`.
- 5 mẫu email (OTP đăng ký, OTP đăng nhập, OTP đặt lại mật khẩu, đã đổi mật khẩu, đăng ký thành công) và mẫu xác minh email. Mẫu dùng bảng HTML với CSS inline, có bản text, logo dạng chữ, hotline và dòng bản quyền.
- Email "đã đổi mật khẩu" sau khi đặt lại hoặc đổi mật khẩu, email chào mừng sau khi kích hoạt. Chỉ gửi tới email đã xác minh; gửi lỗi không làm hỏng thao tác.
- Giới hạn OTP theo tài khoản (10 mã/giờ) và theo IP (30 mã/giờ), áp cho cả SMS và email.
- Biến môi trường `EMAIL_PROVIDER`, `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_FROM_NAME`, `EMAIL_SUPPORT_ADDRESS`, `EMAIL_DAILY_LIMIT`, `EMAIL_MONTHLY_LIMIT`, có kiểm tra khi khởi động. Production cấm `log` và cấm địa chỉ gửi `@resend.dev`.
- Migration `identity_email_otp`: `otp_challenges.email`, `phone` cho phép null, ràng buộc "đúng một đích", index theo email và IP; giá trị `VERIFY_EMAIL`; bảng `email_deliveries` (RLS, thu hồi quyền Data API). Migration chỉ thêm, không xóa hay sửa dữ liệu.
- `apps/web`:
  - đăng ký 2 bước bằng email, với lỗi trùng email / số hiện dưới từng ô, bước nhập mã hiện email nhận và cho sửa email, tự chuyển tới trang tài khoản;
  - đăng nhập bằng email / SĐT + mật khẩu hoặc mã email;
  - quên mật khẩu bằng email;
  - xác minh email trong hồ sơ;
  - banner gọn trên mobile.

### Bảo mật (rà soát mã nguồn)
- Đăng nhập / đặt lại mật khẩu bằng mã SMS chỉ dành cho số **đã xác minh**: tài khoản đăng ký bằng email có số liên hệ chưa xác minh, trước đây người giữ số đó nhận được mã SMS và chiếm được tài khoản.
- Chỉ email / số **đã xác minh** mới bị báo "đã có tài khoản" khi đăng ký; email / số chưa xác minh ở tài khoản khác được gỡ khỏi tài khoản đó, nên không ai chiếm trước được email / số của người khác.
- Đổi hoặc gỡ email đã xác minh trong hồ sơ cần mật khẩu hiện tại, và gửi email báo tới địa chỉ cũ (mẫu `EMAIL_CHANGED`).
- Email mã đăng ký không còn chèn họ tên (gửi tới địa chỉ chưa xác minh); họ tên khi đăng ký chỉ nhận chữ cái, khoảng trắng, dấu chấm, nháy, gạch nối.
- Gửi mã lỗi không còn làm mất mã đang dùng: mã cũ chỉ bị vô hiệu sau khi gửi được mã mới; mã gửi lỗi bị vô hiệu nhưng vẫn tính vào thời gian chờ và giới hạn (trước đây bị xóa, nên gọi lại liên tục được).
- Luồng đăng ký cũ không còn gửi email "đã có tài khoản" qua Resend (dễ bị lạm dụng để spam và đốt hạn mức). Email không gửi thật không kiểm tra hạn mức, để lỗi hết hạn mức không lộ email nào đã đăng ký.
- Giới hạn theo IP bỏ qua địa chỉ loopback (proxy cùng máy khi `TRUST_PROXY=false`), để không thành giới hạn chung cả website. Production cần `TRUST_PROXY=true` sau Nginx để có IP thật.

### Thay đổi
- `PhoneAuthService.loginWithPassword` dùng chung `LoginService` (cùng chính sách khóa).
- Luồng liên kết email cũ (`/auth/register`, `/auth/forgot-password`) không gửi email liên kết qua Resend (chưa có trang nhận liên kết); giao diện dùng luồng mã email.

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
