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
| Xác thực | Access token JWT ngắn hạn; refresh token opaque trong cookie HttpOnly, lưu bản băm, xoay vòng; phát hiện dùng lại token thì thu hồi cả chuỗi phiên | Gửi email xác minh, đặt lại mật khẩu qua nhà cung cấp thật |
| Phân quyền | AuthGuard → RolesGuard → PermissionsGuard; quyền đọc từ database mỗi request (thu hồi có hiệu lực ngay); kiểm tra quyền sở hữu tin (tài khoản khác nhận 404); không cho tự duyệt tin của mình. Kiểm duyệt và xem lead chỉ dành cho `ADMIN`, `SUPER_ADMIN` (chưa có vai trò kiểm duyệt riêng) | Quản lý role qua giao diện |
| Đăng ký bằng SĐT | Kích hoạt cần cả mã OTP và mật khẩu đang chờ xác minh (UPDATE có điều kiện): đăng ký đè số chưa xác minh không chiếm được tài khoản | |
| Website công khai | Chuỗi từ API được escape trước khi ghép HTML (chống stored XSS) | Content-Security-Policy |
| Mật khẩu | Argon2; so với hash giả khi email không tồn tại | |
| Chống dò tài khoản | Đăng ký, quên mật khẩu trả cùng một phản hồi dù email có tồn tại hay không | |
| Kiểm tra đầu vào | Zod cho body, params, query | |
| Giới hạn tần suất | Theo IP: thông tin đăng nhập 10/phút, refresh 30/phút, form công khai 5/10 phút | Bộ đếm dùng chung khi chạy nhiều instance |
| OTP | 6 số, chỉ lưu HMAC; hết hạn 5 phút; gửi lại sau 60 giây, tối đa 5 mã/giờ/số; tối đa 5 lượt nhập, lượt được giữ nguyên tử trước khi so mã (chặn đoán song song); dùng một lần; mã mới vô hiệu mã cũ; `SMS_PROVIDER=log` không bao giờ dùng ở production | Nhà cung cấp SMS thật |
| Dữ liệu riêng tư | API công khai không trả thông tin liên hệ chủ nhà, địa chỉ đầy đủ, ghi chú nội bộ; vị trí công khai mặc định lệch 150–350 m theo HMAC với khóa bí mật phía server (chính xác chỉ khi người đăng chọn) | |
| Log | Che chuỗi kết nối và mật khẩu; lỗi database không lộ ra phản hồi; sự kiện bảo mật không chứa mật khẩu hay token | |
| Nhật ký kiểm toán | Sự kiện bảo mật ghi dạng JSON qua logger ứng dụng | Lưu bất biến trong database (module `platform/audit-logs`); ghi cả duyệt tin, gán lead |
| Database | Backend chỉ kết nối Postgres trực tiếp (SSL, xác minh CA). RLS bật trên 25/25 bảng (gồm `_prisma_migrations`), không có policy; thu hồi mọi quyền của `anon`, `authenticated`, `service_role` trên bảng, sequence, function và default privileges của `postgres` (migration `supabase_privilege_hardening`) | Tắt hoặc giới hạn Data API trong Dashboard (default privileges của `supabase_admin` không sửa được bằng migration); sao lưu định kỳ, thử khôi phục |
| Secret | Chỉ ở `.env` (bị Git bỏ qua); kiểm tra độ dài khóa JWT khi khởi động | GitHub Secrets / secret manager |
| Tải file | Ảnh tin đăng: kiểm tra định dạng thật, ≤ 10 MB, chuyển WebP, bỏ EXIF/GPS; bucket Supabase riêng tư, URL ký 1 giờ; ảnh tin chưa duyệt không công khai; Storage lỗi → 503, không tạo bản ghi mồ côi | Quét mã độc |
| Vận chuyển | CORS theo danh sách origin; Swagger tắt ở production và bị Nginx chặn | HTTPS, security headers (CSP, HSTS) |
| Kiểm thử bảo mật | Test tự động cho các luật xác thực, phân quyền, che dữ liệu | Quét phụ thuộc và SAST trong CI |

## Trạng thái credential (2026-12-17)

- Mật khẩu database và `SUPABASE_SECRET_KEY` từng bị lộ ngoài repository. Quét toàn bộ lịch sử Git (mọi nhánh): không có secret thật; các chuỗi kết nối trong lịch sử đều là ví dụ (`example.test`, `localhost`).
- **Cần xoay vòng** trước khi coi là an toàn: đặt lại mật khẩu database, tạo khóa secret mới rồi vô hiệu khóa cũ, cập nhật `apps/api/.env` trên máy, xem Logs Explorer của Supabase để kiểm tra truy cập lạ. Trạng thái xoay vòng do chủ dự án xác nhận; tài liệu này không chứa giá trị secret.

## Khi lộ secret

1. Dừng mọi thao tác có thể làm lộ thêm.
2. Báo ngay cho chủ dự án.
3. Thu hồi và tạo lại credential bị lộ (mật khẩu database, khóa API, khóa JWT).
4. Không tự viết lại lịch sử Git khi chưa được chủ dự án cho phép.
