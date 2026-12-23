import type { Metadata } from 'next';
import { Playfair_Display, Manrope } from 'next/font/google';
import { HeaderAccount } from '@/features/auth/components/HeaderAccount';
import { SessionProvider } from '@/features/auth/session-context';
import { FOOTER_CATEGORIES, FOOTER_QUICK, HOTLINE, MAIN_NAV } from '@/features/site/site-links';
import './globals.css';

const playfair = Playfair_Display({
  subsets: ['latin', 'vietnamese'],
  variable: '--font-playfair',
  display: 'swap',
});

const manrope = Manrope({
  subsets: ['latin', 'vietnamese'],
  variable: '--font-manrope',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Asteria Property — Nền tảng Bất động sản Doanh nghiệp',
  description: 'Môi giới, ký gửi và phân phối bất động sản cao cấp F1 & Độc quyền tại TP. Hồ Chí Minh.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" className={`${playfair.variable} ${manrope.variable}`}>
      <body className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
        <SessionProvider>
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 z-50 bg-red-700 text-white px-4 py-2 rounded">
          Bỏ qua điều hướng
        </a>
        <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
            <a href="/" className="flex items-center gap-2 group">
              <span className="w-8 h-8 rounded bg-red-800 text-white flex items-center justify-center font-serif font-bold text-lg">A</span>
              <span className="font-serif font-bold tracking-wider text-xl text-slate-900">ASTERIA <small className="text-xs tracking-widest text-red-800 font-sans block">PROPERTY</small></span>
            </a>
            <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-700" aria-label="Điều hướng chính">
              {MAIN_NAV.map((item) => (
                <a key={item.href} href={item.href} className="hover:text-red-800 transition">
                  {item.label}
                </a>
              ))}
            </nav>
            <div className="flex items-center gap-3 sm:gap-4">
              <details className="relative lg:hidden">
                <summary className="flex min-h-[44px] cursor-pointer list-none items-center rounded-lg px-2 text-sm font-semibold text-slate-700 hover:text-red-800 [&::-webkit-details-marker]:hidden">
                  <span aria-hidden="true" className="text-lg leading-none">☰</span>
                  <span className="sr-only">Mở menu điều hướng</span>
                </summary>
                <nav
                  aria-label="Điều hướng di động"
                  className="absolute right-0 top-full z-50 mt-2 w-56 rounded-xl border border-slate-200 bg-white py-2 shadow-lg"
                >
                  {MAIN_NAV.map((item) => (
                    <a key={item.href} href={item.href} className="flex min-h-[44px] items-center px-4 text-base text-slate-800 hover:bg-slate-50">
                      {item.label}
                    </a>
                  ))}
                </nav>
              </details>
              <HeaderAccount />
            </div>
          </div>
        </header>
        <main id="main" className="flex-1">
          {children}
        </main>
        <footer className="border-t border-slate-800 bg-slate-900 text-slate-300">
          <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 text-sm sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
            <div>
              <p className="font-serif text-lg font-bold tracking-wider text-white">ASTERIA PROPERTY</p>
              <p className="mt-3 text-slate-400">
                Doanh nghiệp trung gian điều phối giao dịch: khách hàng liên hệ qua chuyên viên Asteria, thông tin chủ nhà được bảo mật.
              </p>
              <a href={`tel:${HOTLINE.tel}`} className="mt-4 inline-flex min-h-[44px] items-center font-semibold text-white hover:text-[#c5a880]">
                Hotline: {HOTLINE.display}
              </a>
            </div>
            <FooterColumn title="Khám phá" links={MAIN_NAV} />
            <FooterColumn title="Danh mục" links={FOOTER_CATEGORIES} />
            <FooterColumn
              title="Hỗ trợ"
              links={[...FOOTER_QUICK, { href: '/dieu-khoan', label: 'Điều khoản sử dụng' }, { href: '/chinh-sach-bao-mat', label: 'Chính sách bảo mật' }]}
            />
          </div>
          <div className="border-t border-slate-800">
            <p className="mx-auto max-w-7xl px-4 py-5 text-xs text-slate-500 sm:px-6 lg:px-8">
              © {new Date().getFullYear()} Asteria Property. Mọi giao dịch được điều phối và bảo mật theo Phương án B.
            </p>
          </div>
        </footer>
        </SessionProvider>
      </body>
    </html>
  );
}

function FooterColumn({ title, links }: { title: string; links: ReadonlyArray<{ href: string; label: string }> }) {
  return (
    <nav aria-label={title}>
      <p className="font-semibold uppercase tracking-wider text-white">{title}</p>
      <ul className="mt-3 space-y-1">
        {links.map((link) => (
          <li key={link.href}>
            <a href={link.href} className="inline-flex min-h-[36px] items-center text-slate-400 hover:text-white">
              {link.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
