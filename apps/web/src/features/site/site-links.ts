/**
 * Liên kết dùng chung cho header / footer của apps/web, trỏ tới các trang của website tĩnh `dist/` (cùng domain:
 * Nginx phục vụ dist/, máy phát triển dùng rewrites.fallback trong next.config.mjs). Giữ đúng danh mục của website tĩnh.
 */
export const MAIN_NAV = [
  { href: '/category.html?group=ban', label: 'Mua' },
  { href: '/category.html?group=thue', label: 'Thuê' },
  { href: '/category.html?group=du-an', label: 'Dự án' },
  { href: '/#advisors', label: 'Chuyên viên' },
  { href: '/analysis.html', label: 'Thị trường' },
  { href: '/news.html', label: 'Tin tức' },
] as const;

export const FOOTER_CATEGORIES = [
  { href: '/category.html?cat=ban-can-ho-chung-cu', label: 'Bán căn hộ chung cư' },
  { href: '/category.html?cat=ban-nha-rieng', label: 'Bán nhà riêng' },
  { href: '/category.html?cat=ban-dat', label: 'Bán đất' },
  { href: '/category.html?cat=cho-thue-can-ho-chung-cu', label: 'Cho thuê căn hộ' },
  { href: '/category.html?cat=cho-thue-nha-rieng', label: 'Cho thuê nhà riêng' },
] as const;

export const FOOTER_QUICK = [
  { href: '/', label: 'Trang chủ' },
  { href: '/wiki.html', label: 'Wiki bất động sản' },
  { href: '/#contact', label: 'Liên hệ tư vấn' },
  { href: '/tai-khoan/dang-tin', label: 'Ký gửi / Đăng tin' },
] as const;

/** Số hotline đang công bố trên website tĩnh. */
export const HOTLINE = { display: '028 7302 3456', tel: '02873023456' } as const;
