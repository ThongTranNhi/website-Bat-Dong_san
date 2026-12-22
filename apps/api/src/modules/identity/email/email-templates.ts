import type { AuthEmail, OtpEmailPurpose } from '../shared/email-sender.js';

/** Thông tin thương hiệu và hỗ trợ in trong email. */
export interface EmailBrand {
  name: string;
  /** Địa chỉ hỗ trợ (không bắt buộc); không có thì email ghi "không trả lời email này". */
  supportAddress?: string;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

/** Hotline công khai đang hiển thị ở chân trang website (dist/). */
const SUPPORT_HOTLINE = '028 7302 3456';
const COPYRIGHT_LINE = '© 2026 Asteria Property. Bản quyền © 2026 Trần Hoàng Thông. Mọi quyền được bảo lưu.';
const NAVY = '#0d1927';
const GOLD = '#c5a880';
const TEXT = '#1f2933';
const MUTED = '#5b6573';
const FONT = "Arial, 'Helvetica Neue', Helvetica, sans-serif";
const VIETNAM_PARTS = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** "10:00 ngày 17/12/2026" theo giờ Việt Nam: đủ năm, dễ đọc. */
function formatVietnamTime(date: Date): string {
  const part = (type: Intl.DateTimeFormatPartTypes) => VIETNAM_PARTS.formatToParts(date).find((p) => p.type === type)?.value ?? '';
  return `${part('hour')}:${part('minute')} ngày ${part('day')}/${part('month')}/${part('year')}`;
}

const OTP_COPY: Record<OtpEmailPurpose, { subject: string; title: string; intro: string }> = {
  REGISTER: {
    subject: 'Mã xác minh đăng ký tài khoản',
    title: 'Xác minh email đăng ký',
    intro: 'Cảm ơn bạn đã đăng ký tài khoản. Nhập mã dưới đây để hoàn tất đăng ký.',
  },
  LOGIN: {
    subject: 'Mã đăng nhập',
    title: 'Mã đăng nhập của bạn',
    intro: 'Bạn vừa yêu cầu đăng nhập bằng mã xác minh. Nhập mã dưới đây để đăng nhập.',
  },
  RESET_PASSWORD: {
    subject: 'Mã đặt lại mật khẩu',
    title: 'Đặt lại mật khẩu',
    intro: 'Bạn vừa yêu cầu đặt lại mật khẩu. Nhập mã dưới đây để tạo mật khẩu mới.',
  },
  VERIFY_EMAIL: {
    subject: 'Mã xác minh địa chỉ email',
    title: 'Xác minh địa chỉ email',
    intro: 'Bạn vừa yêu cầu xác minh email cho tài khoản. Nhập mã dưới đây để xác minh.',
  },
};

/** Thoát ký tự HTML cho mọi giá trị động (tên người dùng, địa chỉ hỗ trợ, ...). */
export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function greeting(name: string | null): string {
  const trimmed = name?.trim();
  return trimmed ? `Xin chào ${trimmed},` : 'Xin chào,';
}

/**
 * Dựng email theo loại. Trả `null` với loại không còn gửi (luồng liên kết cũ, xem `isDeliverableEmail`).
 */
export function renderAuthEmail(email: AuthEmail, brand: EmailBrand): RenderedEmail | null {
  switch (email.type) {
    case 'OTP': {
      const copy = OTP_COPY[email.purpose];
      return layout(brand, {
        subject: `${copy.subject} – ${brand.name}`,
        preheader: `Mã có hiệu lực ${email.expiresInMinutes} phút. Không chia sẻ mã cho bất kỳ ai.`,
        title: copy.title,
        paragraphs: [greeting(email.recipientName), copy.intro],
        code: email.code,
        notes: [
          `Mã có hiệu lực trong ${email.expiresInMinutes} phút và chỉ dùng được một lần.`,
          'Không chia sẻ mã này cho bất kỳ ai, kể cả người tự nhận là nhân viên của chúng tôi.',
          'Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email; tài khoản của bạn vẫn an toàn.',
        ],
      });
    }
    case 'PASSWORD_CHANGED':
      return layout(brand, {
        subject: `Mật khẩu đã được thay đổi – ${brand.name}`,
        preheader: 'Mật khẩu tài khoản của bạn vừa được thay đổi.',
        title: 'Mật khẩu đã được thay đổi',
        paragraphs: [
          greeting(email.recipientName),
          `Mật khẩu tài khoản của bạn đã được thay đổi lúc ${formatVietnamTime(email.changedAt)} (giờ Việt Nam). ` +
            'Các phiên đăng nhập trên thiết bị khác đã được đăng xuất.',
        ],
        notes: [
          'Nếu chính bạn thực hiện, bạn không cần làm gì thêm.',
          'Nếu không phải bạn, hãy đặt lại mật khẩu ngay bằng chức năng "Quên mật khẩu" và liên hệ bộ phận hỗ trợ.',
        ],
      });
    case 'WELCOME':
      return layout(brand, {
        subject: `Đăng ký thành công – ${brand.name}`,
        preheader: 'Tài khoản của bạn đã sẵn sàng.',
        title: 'Đăng ký thành công',
        paragraphs: [
          greeting(email.recipientName),
          'Tài khoản của bạn đã được kích hoạt. Bạn có thể đăng nhập để cập nhật hồ sơ, đăng tin bán hoặc cho thuê ' +
            'bất động sản và theo dõi trạng thái duyệt tin.',
        ],
        notes: [
          'Chúng tôi không bao giờ hỏi mật khẩu hay mã xác minh của bạn qua điện thoại, email hoặc tin nhắn.',
        ],
      });
    case 'EMAIL_CHANGED':
      return layout(brand, {
        subject: `Email tài khoản đã được thay đổi – ${brand.name}`,
        preheader: 'Email đăng nhập của tài khoản vừa được thay đổi.',
        title: 'Email tài khoản đã được thay đổi',
        paragraphs: [
          greeting(email.recipientName),
          `Lúc ${formatVietnamTime(email.changedAt)} (giờ Việt Nam), email của tài khoản đã được đổi khỏi địa chỉ này. ` +
            'Từ nay mã đăng nhập và mã đặt lại mật khẩu sẽ không gửi tới địa chỉ này nữa.',
        ],
        notes: [
          'Nếu chính bạn thực hiện, bạn không cần làm gì thêm.',
          'Nếu không phải bạn, hãy liên hệ ngay bộ phận hỗ trợ để khóa tài khoản.',
        ],
      });
    case 'ACCOUNT_ALREADY_EXISTS':
    case 'EMAIL_VERIFICATION':
    case 'PASSWORD_RESET':
      return null;
  }
}

interface LayoutContent {
  subject: string;
  preheader: string;
  title: string;
  paragraphs: string[];
  code?: string;
  notes: string[];
}

function supportLines(brand: EmailBrand): { html: string; text: string } {
  const email = brand.supportAddress;
  const html =
    `Cần hỗ trợ? Gọi hotline <strong style="color:${TEXT};">${SUPPORT_HOTLINE}</strong>` +
    (email
      ? ` hoặc email <a href="mailto:${escapeHtml(email)}" style="color:${NAVY};">${escapeHtml(email)}</a>.`
      : '. Email này được gửi tự động, vui lòng không trả lời.');
  const text =
    `Cần hỗ trợ? Gọi hotline ${SUPPORT_HOTLINE}` +
    (email ? ` hoặc email ${email}.` : '. Email này được gửi tự động, vui lòng không trả lời.');
  return { html, text };
}

/**
 * Khung email dạng bảng, CSS inline, rộng tối đa 560px: hiển thị đúng trên Gmail, Outlook (kể cả bản desktop
 * dùng Word để dựng) và điện thoại. Logo là chữ, không dùng ảnh (nhiều ứng dụng chặn ảnh mặc định).
 */
function layout(brand: EmailBrand, content: LayoutContent): RenderedEmail {
  const support = supportLines(brand);
  const brandName = escapeHtml(brand.name);
  const paragraphs = content.paragraphs
    .map(
      (paragraph) =>
        `<p style="margin:0 0 16px;font-family:${FONT};font-size:16px;line-height:24px;color:${TEXT};">${escapeHtml(paragraph)}</p>`,
    )
    .join('');
  const code = content.code
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:8px auto 24px;">
<tr><td align="center" style="background:#f6f1e7;border:1px solid ${GOLD};border-radius:8px;padding:16px 28px;">
<span style="font-family:'Courier New',Courier,monospace;font-size:34px;line-height:40px;font-weight:bold;letter-spacing:8px;color:${NAVY};">${escapeHtml(content.code)}</span>
</td></tr></table>`
    : '';
  const notes = content.notes
    .map(
      (note) =>
        `<li style="margin:0 0 8px;font-family:${FONT};font-size:14px;line-height:21px;color:${MUTED};">${escapeHtml(note)}</li>`,
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<title>${escapeHtml(content.subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f2f3f5;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#f2f3f5;">${escapeHtml(content.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f2f3f5;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#ffffff;border-radius:8px;">
<tr><td style="background:${NAVY};border-radius:8px 8px 0 0;padding:22px 28px;">
<span style="font-family:${FONT};font-size:20px;line-height:24px;font-weight:bold;letter-spacing:2px;color:${GOLD};">&#8962; ${brandName.toUpperCase()}</span>
</td></tr>
<tr><td style="padding:28px 28px 8px;">
<h1 style="margin:0 0 20px;font-family:${FONT};font-size:22px;line-height:30px;color:${NAVY};">${escapeHtml(content.title)}</h1>
${paragraphs}
${code}
<ul style="margin:0 0 20px;padding:0 0 0 20px;">${notes}</ul>
</td></tr>
<tr><td style="padding:16px 28px 24px;border-top:1px solid #e4e7eb;">
<p style="margin:0 0 8px;font-family:${FONT};font-size:13px;line-height:20px;color:${MUTED};">${support.html}</p>
<p style="margin:0;font-family:${FONT};font-size:12px;line-height:18px;color:#8a929c;">${escapeHtml(COPYRIGHT_LINE)}</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    brand.name.toUpperCase(),
    '',
    content.title,
    '',
    ...content.paragraphs,
    ...(content.code ? ['', `MÃ XÁC MINH: ${content.code}`, ''] : ['']),
    ...content.notes.map((note) => `- ${note}`),
    '',
    support.text,
    COPYRIGHT_LINE,
  ].join('\n');

  return { subject: content.subject, html, text };
}
