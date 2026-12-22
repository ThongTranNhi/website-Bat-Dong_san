'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { type AccessToken, ApiError, emailAuthApi, isAccessToken, takenFields } from './api';
import { useAuthOptions } from './auth-options';
import { AuthShell } from './components/AuthShell';
import { Alert, Checkbox, PasswordField, PasswordStrength, PhoneField, SubmitButton, TextField } from './components/fields';
import { VerifyCodeStep } from './components/VerifyCodeStep';
import { useSession } from './session-context';
import {
  passwordStrength,
  validateConfirm,
  validateEmail,
  validatePersonName,
  validateNewPassword,
  validatePhone,
  safeNextPath,
} from './validation';

type Step = 'details' | 'verify' | 'done';
const STEPS: Array<{ key: Step; label: string }> = [
  { key: 'details', label: 'Thông tin' },
  { key: 'verify', label: 'Xác minh email' },
  { key: 'done', label: 'Hoàn tất' },
];
/** Thời gian hiển thị thông báo thành công trước khi tự chuyển sang trang tài khoản. */
const REDIRECT_DELAY_MS = 2500;
const TAKEN_MESSAGES = {
  email: 'Email này đã có tài khoản. Hãy đăng nhập hoặc dùng "Quên mật khẩu".',
  phone: 'Số điện thoại này đã có tài khoản. Hãy đăng nhập hoặc dùng số khác.',
} as const;

interface Form {
  fullName: string;
  phone: string;
  email: string;
  password: string;
  confirmPassword: string;
  acceptTerms: boolean;
}
type Errors = Partial<Record<keyof Form, string | null>>;

function validate(form: Form): Errors {
  return {
    fullName: validatePersonName(form.fullName),
    email: validateEmail(form.email),
    phone: validatePhone(form.phone),
    password: validateNewPassword(form.password),
    confirmPassword: validateConfirm(form.password, form.confirmPassword),
    acceptTerms: form.acceptTerms ? null : 'Bạn cần đồng ý với điều khoản để tiếp tục.',
  };
}

export function RegisterFlow() {
  const router = useRouter();
  const session = useSession();
  const options = useAuthOptions();
  const demo = options?.demoMode === true;
  // Trang muốn mở trước khi đăng ký (ví dụ "Đăng tin"); chỉ nhận đường dẫn nội bộ.
  const next = safeNextPath(useSearchParams().get('next'));
  /** Đăng ký Demo xong ngay (không có bước nhập mã). */
  const [instant, setInstant] = useState(false);
  /** Khóa đồng bộ: bấm hai lần liên tiếp chỉ gửi một yêu cầu. */
  const submitting = useRef(false);
  const [step, setStep] = useState<Step>('details');
  const [form, setForm] = useState<Form>({
    fullName: '',
    phone: '',
    email: '',
    password: '',
    confirmPassword: '',
    acceptTerms: false,
  });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [resendAfter, setResendAfter] = useState(60);

  useEffect(() => {
    if (step !== 'done') return;
    const timer = window.setTimeout(() => router.push(next), REDIRECT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [step, router, next]);

  const set = (key: keyof Form) => (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = key === 'acceptTerms' ? event.target.checked : event.target.value;
    setForm((current) => ({ ...current, [key]: value }));
    if (errors[key]) setErrors((current) => ({ ...current, [key]: null }));
  };

  async function submitDetails(event: React.FormEvent) {
    event.preventDefault();
    const found = validate(form);
    setErrors(found);
    if (Object.values(found).some(Boolean) || submitting.current) return;

    submitting.current = true;
    setPending(true);
    setFormError(null);
    try {
      const result = await emailAuthApi.register({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        confirmPassword: form.confirmPassword,
        acceptTerms: form.acceptTerms,
      });
      if (isAccessToken(result)) {
        await session.signIn(result);
        setInstant(true);
        setStep('done');
        return;
      }
      setResendAfter(result.resendAfterSeconds);
      setStep('verify');
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'OTP_RESEND_TOO_SOON') {
        // Vừa gửi mã cho email này: chuyển sang bước nhập mã (mã trước vẫn dùng được).
        setResendAfter(caught.retryAfterSeconds ?? 60);
        setStep('verify');
      } else if (caught instanceof ApiError && takenFields(caught).length > 0) {
        // Báo lỗi ngay dưới ô bị trùng.
        const fields = takenFields(caught);
        setErrors((current) => ({
          ...current,
          ...(fields.includes('email') ? { email: TAKEN_MESSAGES.email } : {}),
          ...(fields.includes('phone') ? { phone: TAKEN_MESSAGES.phone } : {}),
        }));
      } else {
        setFormError(caught instanceof ApiError ? caught.message : 'Đã có lỗi xảy ra. Vui lòng thử lại.');
      }
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  const stepIndex = STEPS.findIndex((item) => item.key === step);
  const doneMessage = instant
    ? 'Đăng ký thành công! Bạn đã đăng nhập. Hãy hoàn thành xác minh tài khoản (Demo) để bắt đầu đăng tin.'
    : 'Email đã được xác minh. Bạn đã đăng nhập và sẽ được chuyển tới trang tài khoản.';

  return (
    <AuthShell
      title={step === 'done' ? 'Chào mừng bạn!' : 'Tạo tài khoản'}
      subtitle={
        step === 'details'
          ? 'Đăng ký bằng email để ký gửi và quản lý tin đăng.'
          : step === 'verify'
            ? 'Nhập mã 6 chữ số chúng tôi vừa gửi tới email của bạn.'
            : instant
              ? 'Tài khoản của bạn đã được tạo.'
              : 'Tài khoản của bạn đã được kích hoạt.'
      }
      footer={
        step === 'details' ? (
          <>
            Đã có tài khoản?{' '}
            <Link href={next === '/tai-khoan' ? '/dang-nhap' : `/dang-nhap?next=${encodeURIComponent(next)}`} className="font-semibold text-[#b39264] hover:underline">
              Đăng nhập
            </Link>
          </>
        ) : null
      }
    >
      {demo ? null : (
      <ol className="mb-8 flex items-center gap-2" aria-label="Các bước đăng ký">
        {STEPS.map((item, index) => (
          <li key={item.key} className="flex flex-1 flex-col gap-1.5" aria-current={index === stepIndex ? 'step' : undefined}>
            <span className={`h-1 rounded ${index <= stepIndex ? 'bg-[#c5a880]' : 'bg-slate-200'}`} />
            <span className={`text-sm ${index === stepIndex ? 'font-semibold text-[#0f172a]' : 'text-slate-500'}`}>
              {index + 1}. {item.label}
            </span>
          </li>
        ))}
      </ol>
      )}

      {step === 'details' ? (
        <form className="space-y-5" noValidate onSubmit={submitDetails}>
          {formError ? <Alert>{formError}</Alert> : null}
          <TextField label="Họ và tên" autoComplete="name" value={form.fullName} onChange={set('fullName')} error={errors.fullName} maxLength={100} required />
          <TextField
            label="Email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={form.email}
            onChange={set('email')}
            error={errors.email}
            hint={demo ? 'Dùng để đăng nhập. Không hiển thị công khai.' : 'Mã xác minh sẽ được gửi tới email này.'}
            maxLength={254}
            required
          />
          <PhoneField label="Số điện thoại" value={form.phone} onChange={set('phone')} error={errors.phone} hint="Dùng để liên hệ và đăng nhập. Không hiển thị công khai." required />
          <div>
            <PasswordField label="Mật khẩu" autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password} hint="Tối thiểu 10 ký tự; nên dùng cụm từ dễ nhớ." required />
            {form.password ? <PasswordStrength score={passwordStrength(form.password)} /> : null}
          </div>
          <PasswordField label="Nhập lại mật khẩu" autoComplete="new-password" value={form.confirmPassword} onChange={set('confirmPassword')} error={errors.confirmPassword} required />
          <Checkbox
            checked={form.acceptTerms}
            onChange={set('acceptTerms')}
            error={errors.acceptTerms}
            label={
              <>
                Tôi đồng ý với{' '}
                <Link href="/dieu-khoan" className="font-semibold text-[#b39264] hover:underline">
                  Điều khoản dịch vụ
                </Link>{' '}
                và{' '}
                <Link href="/chinh-sach-bao-mat" className="font-semibold text-[#b39264] hover:underline">
                  Chính sách bảo mật
                </Link>
                .
              </>
            }
          />
          <SubmitButton pending={pending || options === null} pendingLabel={options === null ? 'Đang tải…' : demo ? 'Đang tạo tài khoản…' : 'Đang gửi mã…'}>
            {demo ? 'Đăng ký' : 'Tiếp tục'}
          </SubmitButton>
        </form>
      ) : null}

      {step === 'verify' ? (
        <VerifyCodeStep
          destination={form.email.trim()}
          resendAfterSeconds={resendAfter}
          resend={() => emailAuthApi.sendOtp(form.email.trim(), 'REGISTER')}
          submit={(code) => emailAuthApi.verifyRegistration(form.email.trim(), code, form.password)}
          onVerified={async (token) => {
            await session.signIn(token as AccessToken);
            setStep('done');
          }}
          onChangeDestination={() => setStep('details')}
          changeLabel="Sửa email"
          submitLabel="Xác minh và kích hoạt"
        />
      ) : null}

      {step === 'done' ? (
        <div className="space-y-6">
          <Alert tone="success">{doneMessage}</Alert>
          <button
            type="button"
            onClick={() => router.push(next)}
            className="flex min-h-[48px] w-full items-center justify-center rounded-lg bg-[#0d1927] px-6 text-base font-semibold text-white hover:bg-[#142232] focus:outline-none focus:ring-2 focus:ring-[#c5a880] focus:ring-offset-2"
          >
            {next === '/tai-khoan' ? 'Vào trang tài khoản' : 'Tiếp tục'}
          </button>
        </div>
      ) : null}
    </AuthShell>
  );
}
