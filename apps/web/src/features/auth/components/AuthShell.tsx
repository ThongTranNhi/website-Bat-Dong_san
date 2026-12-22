import Link from 'next/link';

/**
 * Bố cục trang xác thực: desktop chia 55/45 (ảnh thương hiệu | biểu mẫu), mobile một cột với banner nhỏ phía trên.
 * Màu và font theo website đang chạy (navy #0d1927, vàng #c5a880, Playfair Display / Manrope).
 */
export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="grid min-h-[calc(100vh-5rem)] content-start lg:content-stretch lg:grid-cols-[55fr_45fr]">
      {/* Mobile / tablet: banner gọn thay cho cột ảnh (ẩn từ lg trở lên). */}
      <div className="relative overflow-hidden bg-[#0d1927] px-5 py-6 text-white sm:px-10 lg:hidden" aria-hidden="true">
        <div className="absolute inset-0 bg-[url('/assets/hero-villa.png')] bg-cover bg-center opacity-30" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0d1927] via-[#0d1927]/80 to-transparent" />
        <div className="relative">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#c5a880]">Asteria Property</p>
          <p className="mt-2 font-serif text-2xl leading-snug">Ký gửi bất động sản, an tâm bảo mật.</p>
        </div>
      </div>
      <aside className="hidden bg-[#0d1927] text-white lg:block" aria-hidden="true">
        {/* Dính dưới header (h-20) để phần giới thiệu luôn trong tầm nhìn khi biểu mẫu dài. */}
        <div className="sticky top-20 h-[calc(100vh-5rem)] overflow-hidden">
        <div className="absolute inset-0 bg-[url('/assets/hero-villa.png')] bg-cover bg-center opacity-35" />
        <div className="absolute inset-0 bg-gradient-to-br from-[#0d1927] via-[#0d1927]/85 to-transparent" />
        <div className="relative flex h-full flex-col justify-end gap-6 p-14 xl:p-20">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#c5a880]">Asteria Property</p>
          <h2 className="max-w-lg font-serif text-5xl leading-tight">Ký gửi bất động sản, an tâm bảo mật.</h2>
          <ul className="max-w-md space-y-3 text-base text-white/75">
            <li>• Số điện thoại và giấy tờ của bạn không bao giờ hiển thị công khai.</li>
            <li>• Mọi tin đăng được kiểm duyệt trước khi xuất hiện trên website.</li>
            <li>• Chuyên viên Asteria điều phối khách mua, bạn không bị làm phiền.</li>
          </ul>
        </div>
        </div>
      </aside>
      <section className="flex items-start justify-center bg-white px-5 py-10 sm:px-10 lg:items-center lg:py-16">
        <div className="w-full max-w-md">
          <h1 className="font-serif text-3xl text-[#0f172a] sm:text-4xl">{title}</h1>
          {subtitle ? <p className="mt-3 text-base text-slate-600">{subtitle}</p> : null}
          <div className="mt-8">{children}</div>
          {footer ? <div className="mt-8 border-t border-slate-200 pt-6 text-base text-slate-600">{footer}</div> : null}
          <p className="mt-6 text-sm text-slate-500">
            <Link href="/" className="underline-offset-4 hover:underline">
              ← Về trang chủ
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
