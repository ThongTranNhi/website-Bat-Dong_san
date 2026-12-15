import type { Metadata } from 'next';
import { Playfair_Display, Manrope } from 'next/font/google';
import { HeaderAccount } from '@/features/auth/components/HeaderAccount';
import { SessionProvider } from '@/features/auth/session-context';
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
            <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-700">
              <a href="/nha-ban" className="hover:text-red-800 transition">Mua</a>
              <a href="/cho-thue" className="hover:text-red-800 transition">Thuê</a>
              <a href="/du-an" className="hover:text-red-800 transition">Dự án F1</a>
              <a href="/lien-he" className="hover:text-red-800 transition">Chuyên viên</a>
              <a href="/tin-tuc" className="hover:text-red-800 transition">Thị trường</a>
            </nav>
            <div className="flex items-center gap-4">
              <HeaderAccount />
              <a href="/tai-khoan/dang-tin" className="bg-red-800 hover:bg-red-900 text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition shadow-sm">
                Ký gửi / Đăng tin
              </a>
            </div>
          </div>
        </header>
        <main id="main" className="flex-1">
          {children}
        </main>
        <footer className="bg-slate-900 text-slate-300 py-12 border-t border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-sm flex flex-col md:flex-row items-center justify-between gap-4">
            <p>© 2026 Asteria Property Vietnam. Mọi giao dịch được điều phối và bảo mật theo Phương án B.</p>
            <div className="flex gap-6 text-slate-400">
              <a href="/chinh-sach-bao-mat" className="hover:text-white">Bảo mật thông tin</a>
              <a href="/dieu-khoan" className="hover:text-white">Điều khoản dịch vụ</a>
              <a href="/lien-he" className="hover:text-white">Hotline: 090 918 8999</a>
            </div>
          </div>
        </footer>
        </SessionProvider>
      </body>
    </html>
  );
}
