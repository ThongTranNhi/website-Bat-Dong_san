import type { Metadata } from 'next';
import { LegalPage } from '@/features/site/LegalPage';

export const metadata: Metadata = { title: 'Điều khoản sử dụng — Asteria Property' };

export default function TermsPage() {
  return (
    <LegalPage
      title="Điều khoản sử dụng"
      updated="12/2026 (dự thảo)"
      sections={[
        {
          heading: 'Phạm vi dịch vụ',
          body: [
            'Asteria Property là doanh nghiệp trung gian điều phối giao dịch bất động sản. Thành viên đăng tin ký gửi; khách hàng quan tâm liên hệ qua chuyên viên của Asteria, không liên hệ trực tiếp với chủ nhà.',
          ],
        },
        {
          heading: 'Tài khoản thành viên',
          body: [
            'Bạn chịu trách nhiệm về tính chính xác của thông tin đăng ký và bảo mật mật khẩu. Không dùng tài khoản của người khác hoặc tạo tài khoản bằng thông tin không thuộc quyền của bạn.',
            'Trong bản Demo, các bước "xác minh email" và "xác minh CCCD" chỉ mang tính minh họa và không phải là xác minh danh tính.',
          ],
        },
        {
          heading: 'Tin đăng ký gửi',
          body: [
            'Tin đăng phải mô tả đúng bất động sản bạn có quyền ký gửi. Mọi tin được kiểm duyệt trước khi công khai; Asteria có thể từ chối, yêu cầu chỉnh sửa hoặc gỡ tin không phù hợp.',
            'Thông tin liên hệ và giấy tờ của chủ nhà không hiển thị công khai; chỉ nhân viên có thẩm quyền của Asteria được xem để xử lý giao dịch.',
          ],
        },
        {
          heading: 'Nội dung bị cấm',
          body: ['Không đăng thông tin sai sự thật, nội dung vi phạm pháp luật, hình ảnh không thuộc quyền sử dụng hoặc dữ liệu cá nhân của người khác.'],
        },
        {
          heading: 'Giới hạn trách nhiệm',
          body: ['Thông tin trên website mang tính tham khảo. Giá, pháp lý và tình trạng bất động sản cần được xác nhận cùng chuyên viên trước khi giao dịch.'],
        },
      ]}
    />
  );
}
