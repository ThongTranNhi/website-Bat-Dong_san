'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { ApiError, type CurrentUser, demoStepsDone } from '../auth/api';
import { useAuthOptions } from '../auth/auth-options';
import { Alert } from '../auth/components/fields';
import { useSession } from '../auth/session-context';
import { safeNextPath } from '../auth/validation';
import { DemoBadge, DemoProgress } from './demo-verification';

type CardState = 'todo' | 'doing' | 'done';

const STATE_LABEL: Record<CardState, { text: string; className: string }> = {
  todo: { text: 'Chưa hoàn thành', className: 'bg-slate-100 text-slate-700' },
  doing: { text: 'Đang thực hiện', className: 'bg-amber-100 text-amber-800' },
  done: { text: 'Đã hoàn thành xác minh Demo', className: 'bg-green-100 text-green-800' },
};

const PRIMARY =
  'inline-flex min-h-[48px] items-center justify-center rounded-lg bg-[#0d1927] px-6 text-base font-semibold text-white hover:bg-[#142232] disabled:cursor-not-allowed disabled:opacity-60';
const SECONDARY =
  'inline-flex min-h-[48px] items-center justify-center rounded-lg border border-slate-300 px-6 text-base font-semibold text-[#0f172a] hover:bg-slate-50';

/** Gọi endpoint xác minh minh họa; backend lưu trạng thái theo tài khoản và trả hồ sơ mới. */
function useCompleteStep() {
  const { authorized, setUser } = useSession();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  async function complete(step: 'email' | 'identity'): Promise<boolean> {
    if (busy.current) return false;
    busy.current = true;
    setPending(true);
    setError(null);
    try {
      setUser(await authorized<CurrentUser>(`/me/verification/demo/${step}`, { method: 'POST' }));
      return true;
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Đã có lỗi xảy ra. Vui lòng thử lại.');
      return false;
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  return { complete, pending, error };
}

/** Trung tâm xác minh tài khoản (Business Demo): Email Demo + CCCD Demo, tiến độ 0/2 → 2/2. */
export function VerificationCenter() {
  const { user } = useSession();
  const options = useAuthOptions();
  const next = useSearchParams().get('next');
  if (!user || !options) {
    return (
      <p className="py-12 text-center text-base text-slate-500" role="status">
        Đang tải…
      </p>
    );
  }
  if (!options.demoMode) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <h1 className="font-serif text-3xl text-[#0f172a]">Xác minh tài khoản</h1>
        <p className="mt-3 text-base text-slate-600">
          Xác minh minh họa không khả dụng. Email được xác minh bằng mã gửi tới hộp thư trong mục Hồ sơ cá nhân.
        </p>
        <Link href="/tai-khoan/ho-so" className={`${SECONDARY} mt-6`}>
          Đến Hồ sơ cá nhân
        </Link>
      </section>
    );
  }

  const done = demoStepsDone(user);
  const target = next ? safeNextPath(next) : null;

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-serif text-3xl text-[#0f172a] sm:text-4xl">Xác minh tài khoản</h1>
          <DemoBadge />
        </div>
        <p className="mt-2 text-base text-slate-600">
          Hoàn thành hai bước dưới đây để đăng tin ký gửi. Đây là quy trình <strong>minh họa</strong> cho bản Demo: hệ thống không
          gửi email, không thu thập hay lưu ảnh giấy tờ thật.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <DemoProgress user={user} />
        {done === 2 ? (
          <div className="mt-4 space-y-4">
            <Alert tone="success">Bạn đã hoàn thành xác minh tài khoản (Demo). Bây giờ bạn có thể đăng tin.</Alert>
            <Link href={target ?? '/tai-khoan/dang-tin'} className={PRIMARY}>
              {target && target !== '/tai-khoan/dang-tin' ? 'Tiếp tục' : 'Đăng tin ngay'}
            </Link>
          </div>
        ) : null}
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <EmailCard user={user} />
        <IdentityCard user={user} />
      </div>
    </div>
  );
}

function CardHeader({ icon, title, state }: { icon: React.ReactNode; title: string; state: CardState }) {
  const label = STATE_LABEL[state];
  return (
    <div className="flex flex-wrap items-start gap-4">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#0d1927] text-[#c5a880]" aria-hidden="true">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="font-serif text-2xl text-[#0f172a]">{title}</h2>
        <span className={`mt-1 inline-flex rounded-full px-2.5 py-0.5 text-sm font-semibold ${label.className}`} role="status">
          {label.text}
        </span>
      </div>
    </div>
  );
}

function EmailCard({ user }: { user: CurrentUser }) {
  const [doing, setDoing] = useState(false);
  const { complete, pending, error } = useCompleteStep();
  const state: CardState = user.demoEmailVerifiedAt ? 'done' : doing ? 'doing' : 'todo';

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <CardHeader
        state={state}
        title="Email Demo"
        icon={
          <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <path d="m4 7 8 6 8-6" />
          </svg>
        }
      />
      <p className="mt-4 break-words text-base text-slate-600">
        Email đăng ký: <strong className="text-[#0f172a]">{user.email ?? 'chưa có'}</strong>
      </p>
      {error ? (
        <div className="mt-4">
          <Alert>{error}</Alert>
        </div>
      ) : null}

      {state === 'done' ? (
        <p className="mt-4 text-base text-green-800">Hoàn thành lúc {new Date(user.demoEmailVerifiedAt as string).toLocaleString('vi-VN')}.</p>
      ) : state === 'doing' ? (
        <div className="mt-4 space-y-4">
          <div className="rounded-lg border border-dashed border-[#c5a880] bg-[#faf6f0] p-4 text-base text-[#5b4a33]">
            <p className="font-semibold">Mô phỏng: hộp thư của bạn</p>
            <p className="mt-1">
              Trong sản phẩm thật, hệ thống sẽ gửi một liên kết xác minh tới email trên. Ở bản Demo không có email nào được gửi — bấm
              “Xác nhận email” để mô phỏng việc mở liên kết.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <button type="button" className={PRIMARY} disabled={pending} onClick={() => void complete('email')}>
              {pending ? 'Đang xác nhận…' : 'Xác nhận email'}
            </button>
            <button type="button" className={SECONDARY} onClick={() => setDoing(false)}>
              Hủy
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <ol className="list-decimal space-y-1 pl-5 text-base text-slate-600">
            <li>Bấm “Bắt đầu xác minh email”.</li>
            <li>Đọc nội dung mô phỏng hộp thư.</li>
            <li>Bấm “Xác nhận email” để hoàn tất.</li>
          </ol>
          <button type="button" className={PRIMARY} disabled={!user.email} onClick={() => setDoing(true)}>
            Bắt đầu xác minh email
          </button>
        </div>
      )}
    </section>
  );
}

const IDENTITY_STEPS = ['Giới thiệu', 'Chụp giấy tờ (minh họa)', 'Xác nhận'];

function IdentityCard({ user }: { user: CurrentUser }) {
  /** -1: chưa bắt đầu; 0..2: bước đang làm. */
  const [step, setStep] = useState(-1);
  const [captured, setCaptured] = useState({ front: false, back: false });
  const [agreed, setAgreed] = useState(false);
  const { complete, pending, error } = useCompleteStep();
  const state: CardState = user.demoIdentityVerifiedAt ? 'done' : step >= 0 ? 'doing' : 'todo';

  function reset() {
    setStep(-1);
    setCaptured({ front: false, back: false });
    setAgreed(false);
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <CardHeader
        state={state}
        title="CCCD Demo"
        icon={
          <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <rect x="2.5" y="5" width="19" height="14" rx="2" />
            <circle cx="8.5" cy="11" r="2.2" />
            <path d="M5.5 16c.6-1.6 1.8-2.4 3-2.4s2.4.8 3 2.4M14 10h5M14 13h4" />
          </svg>
        }
      />
      <div className="mt-4">
        <IllustrativeIdCard />
      </div>
      {error ? (
        <div className="mt-4">
          <Alert>{error}</Alert>
        </div>
      ) : null}

      {state === 'done' ? (
        <p className="mt-4 text-base text-green-800">
          Hoàn thành lúc {new Date(user.demoIdentityVerifiedAt as string).toLocaleString('vi-VN')}. Không có ảnh hay số giấy tờ
          nào được lưu.
        </p>
      ) : state === 'todo' ? (
        <div className="mt-4 space-y-4">
          <p className="text-base text-slate-600">
            Quy trình 3 bước mô phỏng việc xác minh căn cước công dân. Bạn <strong>không</strong> cần và <strong>không</strong> nên
            nhập số CCCD hay tải ảnh giấy tờ thật.
          </p>
          <button type="button" className={PRIMARY} onClick={() => setStep(0)}>
            Bắt đầu xác minh CCCD
          </button>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <ol className="flex gap-2" aria-label="Các bước xác minh CCCD">
            {IDENTITY_STEPS.map((label, index) => (
              <li key={label} className="flex flex-1 flex-col gap-1.5" aria-current={index === step ? 'step' : undefined}>
                <span className={`h-1 rounded ${index <= step ? 'bg-[#c5a880]' : 'bg-slate-200'}`} />
                <span className={`text-sm ${index === step ? 'font-semibold text-[#0f172a]' : 'text-slate-500'}`}>
                  {index + 1}. {label}
                </span>
              </li>
            ))}
          </ol>

          {step === 0 ? (
            <p className="text-base text-slate-600">
              Trong sản phẩm thật, bạn sẽ chụp hai mặt CCCD để đối chiếu thông tin. Ở bản Demo, các bước chỉ minh họa trải nghiệm — hệ
              thống chỉ ghi nhận rằng bạn đã hoàn thành quy trình.
            </p>
          ) : null}

          {step === 1 ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {(['front', 'back'] as const).map((side) => (
                <button
                  key={side}
                  type="button"
                  aria-pressed={captured[side]}
                  onClick={() => setCaptured((current) => ({ ...current, [side]: true }))}
                  className={`flex min-h-[96px] flex-col items-center justify-center rounded-lg border-2 border-dashed p-4 text-base transition ${
                    captured[side] ? 'border-green-500 bg-green-50 text-green-800' : 'border-slate-300 text-slate-600 hover:border-[#c5a880]'
                  }`}
                >
                  <span className="font-semibold">{side === 'front' ? 'Mặt trước' : 'Mặt sau'}</span>
                  <span className="text-sm">{captured[side] ? '✓ Đã chụp (minh họa)' : 'Bấm để mô phỏng chụp ảnh'}</span>
                </button>
              ))}
            </div>
          ) : null}

          {step === 2 ? (
            <label className="flex min-h-[44px] items-start gap-3 text-base text-slate-700">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(event) => setAgreed(event.target.checked)}
                className="mt-1 h-5 w-5 shrink-0 accent-[#0d1927]"
              />
              Tôi hiểu đây là xác minh minh họa cho bản Demo, không thay thế xác minh danh tính thật.
            </label>
          ) : null}

          <div className="flex flex-col gap-3 sm:flex-row">
            {step < 2 ? (
              <button
                type="button"
                className={PRIMARY}
                disabled={step === 1 && !(captured.front && captured.back)}
                onClick={() => setStep(step + 1)}
              >
                Tiếp tục
              </button>
            ) : (
              <button
                type="button"
                className={PRIMARY}
                disabled={!agreed || pending}
                onClick={async () => {
                  if (await complete('identity')) reset();
                }}
              >
                {pending ? 'Đang hoàn tất…' : 'Hoàn tất xác minh'}
              </button>
            )}
            <button type="button" className={SECONDARY} onClick={step === 0 ? reset : () => setStep(step - 1)}>
              {step === 0 ? 'Hủy' : 'Quay lại'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/** Ảnh CCCD minh họa vẽ bằng SVG: không chứa thông tin cá nhân hay số giấy tờ. */
function IllustrativeIdCard() {
  return (
    <figure className="mx-auto max-w-sm">
      <svg viewBox="0 0 340 214" className="h-auto w-full" role="img" aria-label="Hình minh họa thẻ căn cước, không chứa thông tin thật">
        <defs>
          <linearGradient id="id-bg" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#eef2f7" />
            <stop offset="1" stopColor="#dbe4ee" />
          </linearGradient>
        </defs>
        <rect x="1" y="1" width="338" height="212" rx="14" fill="url(#id-bg)" stroke="#94a3b8" />
        <rect x="1" y="1" width="338" height="40" rx="14" fill="#0d1927" />
        <rect x="1" y="27" width="338" height="14" fill="#0d1927" />
        <text x="170" y="27" textAnchor="middle" fontSize="14" fontWeight="700" fill="#c5a880" letterSpacing="2">
          CĂN CƯỚC · MINH HỌA
        </text>
        <rect x="22" y="58" width="78" height="100" rx="8" fill="#cbd5e1" />
        <circle cx="61" cy="94" r="18" fill="#94a3b8" />
        <path d="M33 150c5-20 17-30 28-30s23 10 28 30Z" fill="#94a3b8" />
        {[64, 88, 112, 136].map((y, index) => (
          <g key={y}>
            <rect x="118" y={y} width="62" height="8" rx="4" fill="#94a3b8" />
            <rect x="188" y={y} width={index % 2 ? 96 : 124} height="8" rx="4" fill="#cbd5e1" />
          </g>
        ))}
        <text x="118" y="184" fontSize="13" fontFamily="monospace" fill="#64748b" letterSpacing="3">
          XXX XXX XXX XXX
        </text>
        <text
          x="170"
          y="128"
          textAnchor="middle"
          fontSize="54"
          fontWeight="800"
          fill="#b91c1c"
          fillOpacity="0.18"
          transform="rotate(-18 170 128)"
        >
          DEMO
        </text>
      </svg>
      <figcaption className="mt-2 text-center text-sm text-slate-500">Hình minh họa — không phải giấy tờ thật</figcaption>
    </figure>
  );
}
