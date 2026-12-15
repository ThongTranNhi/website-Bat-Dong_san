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
| Phân quyền | AuthGuard → RolesGuard → PermissionsGuard; kiểm tra quyền sở hữu tin; không cho tự duyệt tin của mình | Quản lý role qua giao diện |
| Mật khẩu | Argon2; so với hash giả khi email không tồn tại | |
| Chống dò tài khoản | Đăng ký, quên mật khẩu trả cùng một phản hồi dù email có tồn tại hay không | |
| Kiểm tra đầu vào | Zod cho body, params, query | |
| Giới hạn tần suất | Theo IP: thông tin đăng nhập 10/phút, refresh 30/phút, form công khai 5/10 phút | Bộ đếm dùng chung khi chạy nhiều instance |
| Dữ liệu riêng tư | API công khai không trả thông tin liên hệ chủ nhà, địa chỉ đầy đủ, tọa độ chính xác | |
| Log | Che chuỗi kết nối và mật khẩu; lỗi database không lộ ra phản hồi; sự kiện bảo mật không chứa mật khẩu hay token | |
| Nhật ký kiểm toán | Sự kiện bảo mật ghi dạng JSON qua logger ứng dụng | Lưu bất biến trong database (module `platform/audit-logs`); ghi cả duyệt tin, gán lead |
| Database | RLS bật trên mọi bảng, thu hồi quyền `anon`/`authenticated` của Supabase; SSL có xác minh CA | Sao lưu định kỳ, thử khôi phục |
| Secret | Chỉ ở `.env` (bị Git bỏ qua); kiểm tra độ dài khóa JWT khi khởi động | GitHub Secrets / secret manager |
| Tải file | Chưa có chức năng tải file | Kiểm tra loại, kích thước, quét file |
| Vận chuyển | CORS theo danh sách origin; Swagger tắt ở production và bị Nginx chặn | HTTPS, security headers (CSP, HSTS) |
| Kiểm thử bảo mật | Test tự động cho các luật xác thực, phân quyền, che dữ liệu | Quét phụ thuộc và SAST trong CI |

## Khi lộ secret

1. Dừng mọi thao tác có thể làm lộ thêm.
2. Báo ngay cho chủ dự án.
3. Thu hồi và tạo lại credential bị lộ (mật khẩu database, khóa API, khóa JWT).
4. Không tự viết lại lịch sử Git khi chưa được chủ dự án cho phép.
