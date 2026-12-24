# Security Policy

## Báo cáo lỗ hổng bảo mật

**Không mở issue công khai** cho lỗ hổng bảo mật.

1. Dùng tính năng **Report a vulnerability** trong tab **Security** của repository trên GitHub (nếu đã được bật), hoặc
2. Liên hệ riêng chủ dự án qua GitHub: [@ThongTranNhi](https://github.com/ThongTranNhi).

Báo cáo nên gồm: mô tả lỗ hổng, cách tái hiện, phạm vi ảnh hưởng và phiên bản / commit liên quan. Không đưa dữ liệu thật của người dùng hay secret vào báo cáo.

Không thử khai thác trên môi trường production, không truy cập hay sửa dữ liệu của người khác, không thực hiện tấn công từ chối dịch vụ.

## Phiên bản được hỗ trợ

Dự án chưa phát hành phiên bản chính thức. Chỉ nhánh `main` được hỗ trợ vá lỗi bảo mật.

## Nguyên tắc bảo mật của dự án (Phương án B)

1. **Bảo mật PII chủ nhà:** tuyệt đối không để lộ số điện thoại, email, Zalo, QR code hay giấy tờ chủ nhà ra public API hay giao diện.
2. **Kiểm duyệt tin đăng:** mọi thay đổi dữ liệu bất động sản quan trọng đều phải qua kiểm duyệt trước khi xuất bản.
3. **Audit log:** mọi hành vi duyệt tin, gán lead, đổi trạng thái giao dịch phải được ghi log bất biến.
4. **Backend là nơi kiểm soát:** quyền hạn, quyền sở hữu, chuyển trạng thái và lọc dữ liệu riêng tư được thực thi ở backend.

## Cơ chế hiện có và dự kiến

| Cơ chế | Đã triển khai | Dự kiến |
|---|---|---|
| Xác thực | Access token JWT ngắn hạn; refresh token opaque trong cookie HttpOnly, lưu bản băm, xoay vòng; phát hiện dùng lại token thì thu hồi cả chuỗi phiên; khóa đăng nhập bằng mật khẩu 15 phút sau 5 lần sai | |
| Phân quyền | AuthGuard → RolesGuard → PermissionsGuard; quyền đọc từ database mỗi request (thu hồi có hiệu lực ngay); kiểm tra quyền sở hữu tin (tài khoản khác nhận 404); không cho tự duyệt tin của mình. Kiểm duyệt chỉ dành cho `ADMIN`, `SUPER_ADMIN`. CRM: Sales (`EMPLOYEE`) chỉ xem / xử lý lead được giao, Trưởng nhóm xem và phân công toàn bộ. Đổi role chỉ gán role thấp hơn role của người thao tác, khóa hàng người dùng khi đổi, thu hồi mọi phiên ngay và ghi nhật ký kiểm toán | |
| Đăng ký | Kích hoạt cần cả mã (email hoặc SMS) và mật khẩu đang chờ xác minh (UPDATE có điều kiện): đăng ký đè email / số chưa xác minh không chiếm được tài khoản. Đăng ký bằng email không đánh dấu số điện thoại đã xác minh; mã SMS đăng nhập / đặt lại mật khẩu chỉ gửi tới số đã xác minh; chỉ email / số đã xác minh mới bị coi là trùng (giá trị chưa xác minh ở tài khoản khác được gỡ); đổi email đã xác minh cần mật khẩu và báo về email cũ; email mã đăng ký không chứa họ tên | |
| Business Demo (`DEMO_MODE`) | Mặc định tắt. Khi bật: tài khoản đăng ký không qua mã nên email / số **không** được đánh dấu đã xác minh; chỉ đăng nhập bằng email cho tài khoản có `demo_registered_at` và chỉ khi còn bật Demo; email / số đã thuộc tài khoản khác bị từ chối (409), không gỡ khỏi tài khoản kia. Xác minh email / CCCD chỉ là minh họa: không gửi email, không nhận số hay ảnh giấy tờ; trạng thái chỉ đổi qua endpoint riêng (không qua `PATCH /me/profile`) và được kiểm tra ở backend trước khi tạo / gửi tin. Tài khoản Demo không có kênh nhận mã nên không bị khóa 15 phút sau 5 lần sai (vẫn có giới hạn 10 lần/phút/IP và độ trễ tối thiểu 600 ms) | Tắt Demo trước khi mở cho người dùng thật |
| Email (Resend) | Khóa API chỉ trong biến môi trường, không ghi log, không gửi ra trình duyệt; log chỉ có loại email và mã lỗi (không có địa chỉ người nhận, mã OTP); email không chứa mật khẩu, CCCD; giá trị động trong template được escape; hạn mức ngày / tháng (mặc định 90 / 2.900) chặn chi phí, hết thì dừng gửi; `EMAIL_PROVIDER=log` bị cấm và bị bỏ qua ở production; production chặn địa chỉ gửi `@resend.dev` | Webhook bounce / complaint; tự tắt gửi tới địa chỉ bị dội |
| Website công khai | Chuỗi từ API được escape trước khi ghép HTML (chống stored XSS); Content-Security-Policy ở chế độ Report-Only (Website: `apps/web/csp.mjs`, Admin: `apps/admin/vercel.json`), báo cáo vi phạm về API và ghi log (bỏ query string) | Thực thi CSP (`CSP_MODE=enforce`) sau khi log sạch; bỏ `unsafe-inline` khi website tĩnh không còn script / onclick viết trong HTML |
| Mật khẩu | Argon2; so với hash giả khi email không tồn tại | |
| Chống dò tài khoản | Gửi mã đăng nhập / quên mật khẩu trả cùng một phản hồi dù email có tài khoản hay không (mã giả, không gửi email); email thật được gửi nền nên thời gian phản hồi, lỗi nhà cung cấp hay hết hạn mức không khác nhau. Đăng nhập: email / số chưa xác minh, sai mật khẩu và định danh không tồn tại trả cùng 401, sau tối thiểu 600 ms (thời gian không phân biệt). Khóa 15 phút sau 5 lần sai mật khẩu chỉ áp dụng khi tài khoản còn kênh nhận mã đang bật. Riêng bước 1 đăng ký bằng email báo rõ email / số đã có tài khoản (yêu cầu giao diện báo lỗi từng ô); có giới hạn 10 lần/phút/IP | Giới hạn chặt hơn cho bước kiểm tra trùng nếu bị lạm dụng |
| Kiểm tra đầu vào | Zod cho body, params, query | |
| Giới hạn tần suất | Theo IP: thông tin đăng nhập 10/phút, refresh 30/phút, form công khai 5/10 phút. IP thật chỉ lấy từ `X-Forwarded-For` khi `TRUST_PROXY=true` và chỉ tin proxy loopback / mạng riêng (load balancer Render). Qua Vercel: middleware Website gửi IP khách kèm `PROXY_SHARED_SECRET`; API chỉ dùng IP đó khi bí mật khớp (so sánh thời gian hằng) và luôn xóa hai header nội bộ; gọi thẳng Render với header giả không có tác dụng; production không miễn giới hạn OTP cho loopback | Bộ đếm dùng chung khi chạy nhiều instance |
| OTP | 6 số (SMS hoặc email), chỉ lưu HMAC gắn với mục đích và đích nhận; hết hạn 5 phút; gửi lại sau 60 giây (kiểm tra và tạo mã nguyên tử theo đích, nên request đồng thời không vượt qua được); tối đa 5 mã/giờ cho một số / email, 10 mã/giờ cho một tài khoản, 30 mã/giờ cho một IP; không trả mã trong phản hồi, không có mã bypass; gửi lỗi thì vô hiệu mã vừa tạo (vẫn tính giới hạn), mã cũ vẫn dùng được; IP loopback (proxy cùng máy) không tính giới hạn IP; tối đa 5 lượt nhập, lượt được giữ nguyên tử trước khi so mã (chặn đoán song song); dùng một lần; mã mới vô hiệu mã cũ; `SMS_PROVIDER=log` không bao giờ dùng ở production | Nhà cung cấp SMS thật |
| Dữ liệu riêng tư | API công khai không trả thông tin liên hệ chủ nhà, địa chỉ đầy đủ, ghi chú nội bộ; vị trí công khai mặc định lệch 150–350 m theo HMAC với khóa bí mật phía server (chính xác chỉ khi người đăng chọn) | |
| Log | Che chuỗi kết nối và mật khẩu; lỗi database không lộ ra phản hồi; sự kiện bảo mật không chứa mật khẩu hay token | |
| Nhật ký kiểm toán | Sự kiện bảo mật ghi dạng JSON qua logger ứng dụng; bảng `audit_logs` (chỉ thêm, không có API sửa / xóa) ghi duyệt tin, gán lead, đổi trạng thái lead / giao dịch, tạo nhân viên, đổi role, xử lý báo cáo vi phạm (migration chờ duyệt) | |
| Database | Backend chỉ kết nối Postgres trực tiếp (SSL, xác minh CA). RLS bật trên 26/26 bảng (gồm `_prisma_migrations`, `email_deliveries`), không có policy; thu hồi mọi quyền của `anon`, `authenticated`, `service_role` trên bảng, sequence, function và default privileges của `postgres` (migration `supabase_privilege_hardening`). 8 bảng mới của CRM / vận hành (migration chờ duyệt) cũng bật RLS, không có policy, không cấp quyền cho các role Data API; `backup.sh` / `restore.sh` sao lưu logic qua SSL, bản sao lưu không bao giờ lên GitHub | Tắt hoặc giới hạn Data API trong Dashboard (default privileges của `supabase_admin` không sửa được bằng migration); lịch sao lưu tự động và thử khôi phục định kỳ |
| Secret | Chỉ ở `.env` trên máy (bị Git bỏ qua) và trong Environment Variables / Secret Files của Vercel, Render (nhập tay trong Dashboard; `render.yaml` chỉ khai báo tên với `sync: false`). `PROXY_SHARED_SECRET` chỉ ở server (không phải biến `NEXT_PUBLIC_*`). CI quét secret bằng gitleaks; kiểm tra độ dài khóa JWT và `PROXY_SHARED_SECRET` khi khởi động, production từ chối giá trị mẫu | |
| Tải file | Ảnh tin đăng: trình duyệt thu nhỏ ảnh lớn trước khi gửi (server không tin bước này, vẫn kiểm tra đầy đủ); kiểm tra định dạng thật, ≤ 10 MB, chuyển WebP, bỏ EXIF/GPS; bucket Supabase riêng tư, URL ký 1 giờ; ảnh tin chưa duyệt không công khai; Storage lỗi → 503, không tạo bản ghi mồ côi | Quét mã độc |
| Vận chuyển | HTTPS do Vercel / Render; CORS theo danh sách origin (Website, Admin, API cùng domain); Swagger tắt ở production và `/api/docs` không được chuyển tiếp; HSTS, `X-Content-Type-Options`, `X-Frame-Options` (Admin: `DENY`), `Referrer-Policy`, `Permissions-Policy`; API không gửi `X-Powered-By` và mặc định `Cache-Control: no-store` để CDN không lưu dữ liệu riêng tư; API ↔ Supabase dùng SSL có xác minh CA | Content-Security-Policy |
| Kiểm thử bảo mật | Test tự động cho các luật xác thực, phân quyền, che dữ liệu; CI: gitleaks, `pnpm audit --prod` (chặn mức high; 0 lỗ hổng ngày 2026-12-24); GitHub Actions ghim theo commit SHA. SAST: CodeQL `security-extended` mỗi push / PR, quét cả website tĩnh `dist/` ở gốc (chỉ bỏ qua thư mục build `apps/*/dist`, `packages/*/dist`, mã Prisma sinh tự động); ruleset `main` chặn merge khi còn cảnh báo CodeQL mức **High / Critical** (hoặc lỗi) chưa xử lý: ngoại lệ chỉ bằng cách chủ dự án dismiss cảnh báo kèm lý do trong tab Security. Test hồi quy cho các lỗ hổng đã sửa: DOM XSS website (`tests/website/dom-xss.test.mjs`), open redirect sau đăng nhập, path traversal khi lưu ảnh, prototype pollution khi vá tin, lọc HTML khi nhập dữ liệu | |

## Trạng thái credential (cập nhật 2026-12-24)

- Mật khẩu database và `SUPABASE_SECRET_KEY` từng bị lộ ngoài repository. Quét toàn bộ lịch sử Git (mọi nhánh): không có secret thật; các chuỗi kết nối trong lịch sử đều là ví dụ (`example.test`, `localhost`).
- **Cần xoay vòng** trước khi coi là an toàn: đặt lại mật khẩu database, tạo khóa secret mới rồi vô hiệu khóa cũ, cập nhật `apps/api/.env` trên máy, xem Logs Explorer của Supabase để kiểm tra truy cập lạ. Trạng thái xoay vòng do chủ dự án xác nhận; tài liệu này không chứa giá trị secret.
- **Bắt buộc trước khi deploy:** chưa tạo service Render / project Vercel production khi hai credential trên chưa được xoay vòng. Giá trị mới chỉ nhập trực tiếp vào Render Dashboard (Environment / Secret Files) và `apps/api/.env` trên máy, không gửi qua chat, issue hay commit. Render không cần `DIRECT_URL` (migration chỉ chạy từ máy chủ dự án).

## Khi lộ secret

1. Dừng mọi thao tác có thể làm lộ thêm.
2. Báo ngay cho chủ dự án.
3. Thu hồi và tạo lại credential bị lộ (mật khẩu database, khóa API, khóa JWT).
4. Không tự viết lại lịch sử Git khi chưa được chủ dự án cho phép.
