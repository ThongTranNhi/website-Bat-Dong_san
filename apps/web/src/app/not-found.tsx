import Link from 'next/link';

export default function NotFound() {
  return (
    <section className="mx-auto flex max-w-xl flex-col items-center px-4 py-20 text-center">
      <p className="font-serif text-6xl text-[#c5a880]">404</p>
      <h1 className="mt-4 font-serif text-3xl text-[#0f172a]">Không tìm thấy trang</h1>
      <p className="mt-3 text-base text-slate-600">Trang bạn tìm có thể đã được di chuyển hoặc không còn tồn tại.</p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <a href="/" className="flex min-h-[48px] items-center justify-center rounded-lg bg-[#0d1927] px-6 text-base font-semibold text-white hover:bg-[#142232]">
          Về trang chủ
        </a>
        <a href="/category.html?group=ban" className="flex min-h-[48px] items-center justify-center rounded-lg border border-slate-300 px-6 text-base font-semibold text-[#0f172a] hover:bg-slate-50">
          Xem nhà đất bán
        </a>
        <Link href="/tai-khoan" className="flex min-h-[48px] items-center justify-center rounded-lg border border-slate-300 px-6 text-base font-semibold text-[#0f172a] hover:bg-slate-50">
          Tài khoản
        </Link>
      </div>
    </section>
  );
}
