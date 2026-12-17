'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { type AccessToken, ApiError, phoneAuthApi } from './api';
import { AuthShell } from './components/AuthShell';
import { Alert, Checkbox, PasswordField, PasswordStrength, PhoneField, SubmitButton, TextField } from './components/fields';
import { VerifyPhoneStep } from './components/VerifyPhoneStep';
import { useSession } from './session-context';
import {
  passwordStrength,
  validateConfirm,
  validateFullName,
  validateNewPassword,
  validateOptionalEmail,
  validatePhone,
} from './validation';

type Step = 'details' | 'verify' | 'done';
const STEPS: Array<{ key: Step; label: string }> = [
  { key: 'details', label: 'Thông tin' },
  { key: 'verify', label: 'Xác minh số' },
  { key: 'done', label: 'Hoàn tất' },
];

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
    fullName: validateFullName(form.fullName),
    phone: validatePhone(form.phone),
    email: validateOptionalEmail(form.email),
    password: validateNewPassword(form.password),
    confirmPassword: validateConfirm(form.password, form.confirmPassword),
    acceptTerms: form.acceptTerms ? null : 'Bạn cần đồng ý với điều khoản để tiếp tục.',
  };
}

export function RegisterFlow() {
  const router = useRouter();
  const session = useSession();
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

  const set = (key: keyof Form) => (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = key === 'acceptTerms' ? event.target.checked : event.target.value;
    setForm((current) => ({ ...current, [key]: value }));
    if (errors[key]) setErrors((current) => ({ ...current, [key]: null }));
  };

  async function submitDetails(event: React.FormEvent) {
    event.preventDefault();
    const found = validate(form);
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;

    setPending(true);
    setFormError(null);
    try {
      const issued = await phoneAuthApi.register({
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || undefined,
        password: form.password,
        confirmPassword: form.confirmPassword,
        acceptTerms: form.acceptTerms,
      });
      setResendAfter(issued.resendAfterSeconds);
      setStep('verify');
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'OTP_RESEND_TOO_SOON') {
        // Đã gửi mã trước đó cho số này: chuyển sang bước nhập mã.
        setResendAfter(caught.retryAfterSeconds ?? 60);
        setStep('verify');
      } else {
        setFormError(caught instanceof ApiError ? caught.message : 'Đã có lỗi xảy ra. Vui lòng thử lại.');
      }
    } finally {
      setPending(false);
    }
  }

  const stepIndex = STEPS.findIndex((item) => item.key === step);

  return (
    <AuthShell
      title={step === 'done' ? 'Chào mừng bạn!' : 'Tạo tài khoản'}
      subtitle={
        step === 'details'
          ? 'Đăng ký bằng số điện thoại để ký gửi và quản lý tin đăng.'
          : step === 'verify'
            ? 'Nhập mã OTP để xác minh số điện thoại.'
            : 'Tài khoản của bạn đã được kích hoạt.'
      }
      footer={
        step === 'details' ? (
          <>
            Đã có tài khoản?{' '}
            <Link href="/dang-nhap" className="font-semibold text-[#b39264] hover:underline">
              Đăng nhập
            </Link>
          </>
        ) : null
      }
    >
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

      {step === 'details' ? (
        <form className="space-y-5" noValidate onSubmit={submitDetails}>
          {formError ? <Alert>{formError}</Alert> : null}
          <TextField label="Họ và tên" autoComplete="name" value={form.fullName} onChange={set('fullName')} error={errors.fullName} maxLength={100} required />
          <PhoneField label="Số điện thoại" value={form.phone} onChange={set('phone')} error={errors.phone} hint="Dùng để đăng nhập. Không hiển thị công khai." required />
          <TextField label="Email (không bắt buộc)" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} maxLength={254} />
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
          <SubmitButton pending={pending} pendingLabel="Đang gửi mã…">
            Tiếp tục
          </SubmitButton>
        </form>
      ) : null}

      {step === 'verify' ? (
        <VerifyPhoneStep
          phone={form.phone.trim()}
          purpose="REGISTER"
          resendAfterSeconds={resendAfter}
          submit={(code) => phoneAuthApi.verifyRegistration(form.phone.trim(), code, form.password)}
          onVerified={async (token) => {
            await session.signIn(token as AccessToken);
            setStep('done');
          }}
          onChangePhone={() => setStep('details')}
          submitLabel="Xác minh và kích hoạt"
        />
      ) : null}

      {step === 'done' ? (
        <div className="space-y-6">
          <Alert tone="success">Số điện thoại đã được xác minh. Bạn đã đăng nhập.</Alert>
          <button
            type="button"
            onClick={() => router.push('/tai-khoan')}
            className="flex min-h-[48px] w-full items-center justify-center rounded-lg bg-[#0d1927] px-6 text-base font-semibold text-white hover:bg-[#142232] focus:outline-none focus:ring-2 focus:ring-[#c5a880] focus:ring-offset-2"
          >
            Vào trang tài khoản
          </button>
        </div>
      ) : null}
    </AuthShell>
  );
}
