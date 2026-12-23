import type { Metadata } from 'next';
import { LegalPage } from '@/features/site/LegalPage';

export const metadata: Metadata = { title: 'Chính sách bảo mật — Asteria Property' };

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Chính sách bảo mật"
      updated="12/2026 (dự thảo)"
      sections={[
        {
          heading: 'Dữ liệu chúng tôi thu thập',
          body: [
            'Tài khoản: họ tên, email, số điện thoại, mật khẩu (chỉ lưu dạng băm, không ai đọc được).',
            'Tin đăng: thông tin bất động sản, hình ảnh, vị trí và thông tin liên hệ của chủ nhà.',
            'Yêu cầu tư vấn: họ tên, số điện thoại, nhu cầu và nội dung bạn gửi qua form.',
            'Bản Demo không thu thập số hay ảnh căn cước công dân.',
          ],
        },
        {
          heading: 'Mục đích sử dụng',
          body: ['Quản lý tài khoản, kiểm duyệt và hiển thị tin đăng, liên hệ tư vấn theo yêu cầu của bạn và bảo vệ an toàn hệ thống.'],
        },
        {
          heading: 'Chia sẻ và hiển thị',
          body: [
            'Số điện thoại, email, giấy tờ và địa chỉ chi tiết của chủ nhà không hiển thị trên website công khai. Vị trí công khai có thể được làm lệch gần đúng theo lựa chọn của người đăng.',
            'Chúng tôi không bán dữ liệu cá nhân cho bên thứ ba.',
          ],
        },
        {
          heading: 'Lưu trữ và bảo vệ',
          body: [
            'Dữ liệu được lưu trên hạ tầng cơ sở dữ liệu và lưu trữ tệp có mã hóa kết nối; ảnh tin chưa duyệt chỉ truy cập qua liên kết có thời hạn.',
            'Phiên đăng nhập dùng cookie HttpOnly, JavaScript trên trang không đọc được.',
          ],
        },
        {
          heading: 'Quyền của bạn',
          body: ['Bạn có thể xem và cập nhật hồ sơ trong mục Tài khoản, đổi mật khẩu, đăng xuất khỏi các thiết bị và gửi yêu cầu xóa tài khoản.'],
        },
      ]}
    />
  );
}
