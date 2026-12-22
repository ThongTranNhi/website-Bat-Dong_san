import Link from 'next/link';

/** Khung trang pháp lý: luôn hiện cảnh báo bản dự thảo cho tới khi doanh nghiệp xác nhận nội dung chính thức. */
export function LegalPage({
  title,
  updated,
  sections,
}: {
  title: string;
  updated: string;
  sections: Array<{ heading: string; body: string[] }>;
}) {
  return (
    <article className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:py-16">
      <p className="text-sm font-bold uppercase tracking-[0.14em] text-[#b39264]">Asteria Property</p>
      <h1 className="mt-2 font-serif text-3xl text-[#0f172a] sm:text-4xl">{title}</h1>
      <p className="mt-2 text-sm text-slate-500">Cập nhật: {updated}</p>
      <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-base text-amber-900" role="note">
        <strong>Bản dự thảo cho Business Demo.</strong> Nội dung cần doanh nghiệp và bộ phận pháp lý xác nhận trước khi công bố
        chính thức; chưa có giá trị ràng buộc.
      </div>
      <div className="mt-8 space-y-8">
        {sections.map((section, index) => (
          <section key={section.heading}>
            <h2 className="font-serif text-2xl text-[#0f172a]">
              {index + 1}. {section.heading}
            </h2>
            {section.body.map((paragraph) => (
              <p key={paragraph} className="mt-3 text-base leading-relaxed text-slate-700">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </div>
      <p className="mt-10 text-base text-slate-700">
        Câu hỏi về nội dung này, vui lòng liên hệ qua <Link href="/#contact" className="font-semibold text-[#b39264] hover:underline">form tư vấn</Link>{' '}
        hoặc hotline <a href="tel:02873023456" className="font-semibold text-[#b39264] hover:underline">028 7302 3456</a>.
      </p>
    </article>
  );
}
