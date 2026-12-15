'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { ApiError } from '../auth/api';
import { Alert, TextField } from '../auth/components/fields';
import { validatePhone } from '../auth/validation';
import { DIRECTION_LABELS, formatPrice, LEGAL_LABELS, MISSING_FIELDS, STATUS_LABELS } from './labels';
import { catalogApi, errorMessage, useListingsApi } from './listings-api';
import { LocationPicker, type Pin } from './LocationPicker';
import { MIN_PHOTOS, PhotoManager } from './PhotoManager';
import type {
  Category,
  Direction,
  LegalStatus,
  ListingPatch,
  LocationOption,
  LocationVisibility,
  MediaView,
  MemberListingDetail,
  TransactionType,
} from './types';

const STEPS = ['Loại tin', 'Vị trí', 'Thông tin & giá', 'Hình ảnh', 'Chủ nhà & gửi duyệt'] as const;

/** Trạng thái biểu mẫu: số giữ dạng chuỗi để người dùng gõ tự nhiên. */
interface FormState {
  transactionType: TransactionType;
  categoryId: string;
  provinceId: string;
  districtId: string;
  wardId: string;
  publicAddress: string;
  fullAddress: string;
  pin: Pin | null;
  locationVisibility: LocationVisibility;
  title: string;
  description: string;
  price: string;
  isNegotiable: boolean;
  area: string;
  bedrooms: string;
  bathrooms: string;
  floors: string;
  frontage: string;
  direction: Direction | '';
  legalStatus: LegalStatus | '';
  mediaIds: string[];
  ownerName: string;
  ownerPhone: string;
  viewingNote: string;
  noteForStaff: string;
}

type Errors = Partial<Record<keyof FormState | 'location', string>>;

const EMPTY: FormState = {
  transactionType: 'SALE',
  categoryId: '',
  provinceId: '',
  districtId: '',
  wardId: '',
  publicAddress: '',
  fullAddress: '',
  pin: null,
  locationVisibility: 'APPROXIMATE',
  title: '',
  description: '',
  price: '',
  isNegotiable: false,
  area: '',
  bedrooms: '',
  bathrooms: '',
  floors: '',
  frontage: '',
  direction: '',
  legalStatus: '',
  mediaIds: [],
  ownerName: '',
  ownerPhone: '',
  viewingNote: '',
  noteForStaff: '',
};

const text = (value: string) => (value.trim() === '' ? null : value.trim());
const number = (value: string) => {
  const normalized = value.replace(/\s/g, '').replace(',', '.');
  return normalized === '' ? null : Number(normalized);
};
const integer = (value: string) => (value.trim() === '' ? null : Number.parseInt(value, 10));
const asText = (value: number | string | null) => (value === null ? '' : String(value));

/** Đường dẫn địa giới từ tỉnh xuống location đã lưu. */
function chainOf(locationId: string, all: LocationOption[]): LocationOption[] {
  const byId = new Map(all.map((location) => [location.id, location]));
  const chain: LocationOption[] = [];
  let current = byId.get(locationId);
  while (current) {
    chain.unshift(current);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return chain;
}

function fromDetail(detail: MemberListingDetail, locations: LocationOption[]): FormState {
  const content = detail.workingRevision.content;
  const chain = chainOf(content.locationId, locations);
  return {
    transactionType: detail.transactionType,
    categoryId: content.categoryId,
    provinceId: chain[0]?.id ?? '',
    districtId: chain[1]?.id ?? '',
    wardId: chain[2]?.id ?? '',
    publicAddress: content.publicAddress ?? '',
    fullAddress: content.fullAddress ?? '',
    pin: content.latitude !== null && content.longitude !== null ? { lat: content.latitude, lng: content.longitude } : null,
    locationVisibility: content.locationVisibility,
    title: content.title ?? '',
    description: content.description ?? '',
    price: asText(content.priceAmount),
    isNegotiable: content.isNegotiable,
    area: asText(content.area),
    bedrooms: asText(content.bedrooms),
    bathrooms: asText(content.bathrooms),
    floors: asText(content.floors),
    frontage: asText(content.frontage),
    direction: content.direction ?? '',
    legalStatus: content.legalStatus ?? '',
    mediaIds: content.mediaIds,
    ownerName: content.ownerName ?? '',
    ownerPhone: content.ownerPhone ?? '',
    viewingNote: content.viewingNote ?? '',
    noteForStaff: content.noteForStaff ?? '',
  };
}

/** Kiểm tra phía trình duyệt cho từng bước (server kiểm tra lại toàn bộ khi lưu và gửi duyệt). */
function validateStep(step: number, form: FormState): Errors {
  const errors: Errors = {};
  if (step === 1 && !form.categoryId) errors.categoryId = 'Chọn loại bất động sản.';
  if (step === 2) {
    if (!form.provinceId) errors.provinceId = 'Chọn tỉnh/thành phố.';
    if (form.publicAddress.trim().length < 3) errors.publicAddress = 'Nhập tên đường hoặc khu vực (hiển thị công khai).';
    if (form.fullAddress.trim().length < 5) errors.fullAddress = 'Nhập địa chỉ chính xác (chỉ doanh nghiệp thấy).';
    if (!form.pin) errors.location = 'Chọn vị trí trên bản đồ.';
  }
  if (step === 3) {
    const title = form.title.trim();
    if (title.length < 5 || title.length > 150) errors.title = 'Tiêu đề từ 5 đến 150 ký tự.';
    if (form.description.trim().length < 20) errors.description = 'Mô tả tối thiểu 20 ký tự.';
    const price = number(form.price);
    if (!form.isNegotiable && (price === null || !Number.isFinite(price) || price <= 0))
      errors.price = 'Nhập giá (VNĐ) hoặc chọn "Thỏa thuận".';
    const area = number(form.area);
    if (area === null || !Number.isFinite(area) || area <= 0) errors.area = 'Nhập diện tích (m²).';
    if (!form.legalStatus) errors.legalStatus = 'Chọn tình trạng pháp lý.';
    for (const key of ['bedrooms', 'bathrooms', 'floors'] as const) {
      const value = integer(form[key]);
      if (value !== null && (!Number.isInteger(value) || value < 0 || value > 200)) errors[key] = 'Nhập số nguyên từ 0 đến 200.';
    }
  }
  if (step === 4 && form.mediaIds.length < MIN_PHOTOS) errors.mediaIds = `Cần ít nhất ${MIN_PHOTOS} ảnh.`;
  if (step === 5) {
    if (form.ownerName.trim().length < 2) errors.ownerName = 'Nhập tên chủ nhà.';
    const phoneError = validatePhone(form.ownerPhone);
    if (phoneError) errors.ownerPhone = phoneError;
  }
  return errors;
}

function locationIdOf(form: FormState): string {
  return form.wardId || form.districtId || form.provinceId;
}

/** Dữ liệu gửi lên API cho các trường thuộc một bước. */
function patchFor(step: number, form: FormState): ListingPatch {
  switch (step) {
    case 1:
      return { categoryId: form.categoryId };
    case 2:
      return {
        locationId: locationIdOf(form),
        publicAddress: text(form.publicAddress),
        fullAddress: text(form.fullAddress),
        latitude: form.pin?.lat ?? null,
        longitude: form.pin?.lng ?? null,
        locationVisibility: form.locationVisibility,
      };
    case 3:
      return {
        title: text(form.title),
        description: text(form.description),
        priceAmount: form.isNegotiable && form.price.trim() === '' ? null : number(form.price),
        isNegotiable: form.isNegotiable,
        area: number(form.area),
        bedrooms: integer(form.bedrooms),
        bathrooms: integer(form.bathrooms),
        floors: integer(form.floors),
        frontage: number(form.frontage),
        direction: form.direction || null,
        legalStatus: form.legalStatus || null,
      };
    case 4:
      return { mediaIds: form.mediaIds };
    default:
      return {
        ownerName: text(form.ownerName),
        ownerPhone: text(form.ownerPhone),
        viewingNote: text(form.viewingNote),
        noteForStaff: text(form.noteForStaff),
      };
  }
}

/** Trình đăng tin 5 bước. Bản nháp được tạo sau bước 2 và tự lưu mỗi khi chuyển bước. */
export function ListingWizard({ listingId, initialStep }: { listingId?: string; initialStep?: number }) {
  const api = useListingsApi();
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
  const [locations, setLocations] = useState<LocationOption[]>([]);
  const [detail, setDetail] = useState<MemberListingDetail | null>(null);
  const [pool, setPool] = useState<MediaView[]>([]);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [step, setStep] = useState(1);
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ tone: 'error' | 'success' | 'info'; text: React.ReactNode } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [categoryList, ...levels] = await Promise.all([
          catalogApi.categories(),
          catalogApi.locations(),
          // Website hiện có ít địa giới (tỉnh/thành và quận), nên tải một lần để dựng các ô chọn.
          fetchLevel('DISTRICT'),
          fetchLevel('WARD'),
        ]);
        const allLocations = levels.flat();
        const loaded = listingId ? await api.get(listingId) : null;
        if (cancelled) return;
        setCategories(categoryList.filter((category) => category.group !== 'du-an'));
        setLocations(allLocations);
        if (loaded) {
          setDetail(loaded);
          setPool(loaded.media);
          setForm(fromDetail(loaded, allLocations));
          setStep(Math.min(Math.max(initialStep ?? 1, 1), 5));
        }
      } catch (caught) {
        if (!cancelled) setStatus({ tone: 'error', text: errorMessage(caught) });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api, listingId, initialStep]);

  const children = useMemo(() => {
    const map = new Map<string, LocationOption[]>();
    for (const location of locations) {
      const key = location.parentId ?? '';
      map.set(key, [...(map.get(key) ?? []), location]);
    }
    map.forEach((list) => list.sort((a, b) => a.name.localeCompare(b.name, 'vi')));
    return map;
  }, [locations]);

  const locked = detail !== null && !detail.workingRevision.isEditable;
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined, ...(key === 'pin' ? { location: undefined } : {}) }));
  };

  /** Lưu các bước đã điền; tạo bản nháp nếu chưa có. Trả bản ghi mới nhất hoặc null nếu lỗi. */
  async function save(steps: number[]): Promise<MemberListingDetail | null> {
    setSaving(true);
    setStatus(null);
    try {
      let current = detail;
      if (!current) {
        current = await api.create({
          transactionType: form.transactionType,
          categoryId: form.categoryId,
          locationId: locationIdOf(form),
          ...patchFor(2, form),
        });
        // Đổi URL sang trang sửa để tải lại trang không tạo thêm bản nháp.
        router.replace(`/tai-khoan/tin-dang/${current.id}?buoc=3`);
      } else {
        const body = Object.assign({}, ...steps.map((each) => patchFor(each, form))) as ListingPatch;
        current = await api.update(current.id, body);
      }
      setDetail(current);
      return current;
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'MEDIA_NOT_IN_LISTING' && detail) {
        const fresh = await api.get(detail.id).catch(() => null);
        if (fresh) {
          setPool(fresh.media);
          set('mediaIds', fresh.workingRevision.content.mediaIds);
        }
      }
      setStatus({ tone: 'error', text: errorMessage(caught) });
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function next() {
    const found = validateStep(step, form);
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;
    // Bước 1 chưa cần lưu khi tin chưa tạo (bản nháp cần vị trí ở bước 2).
    if (detail || step >= 2) {
      if (!(await save(detail ? [step] : [1, 2]))) return;
    }
    setStep((current) => Math.min(current + 1, 5));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function saveDraft() {
    if (!detail && step < 2) return;
    if (!detail) {
      const found = { ...validateStep(1, form), ...validateStep(2, form) };
      setErrors(found);
      if (Object.values(found).some(Boolean)) return;
    }
    const saved = await save(detail ? [1, 2, 3, 4, 5] : [1, 2]);
    if (saved) setStatus({ tone: 'success', text: 'Đã lưu bản nháp.' });
  }

  async function submit() {
    const found = validateStep(5, form);
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;
    const saved = await save([1, 2, 3, 4, 5]);
    if (!saved) return;
    setSaving(true);
    try {
      await api.action(saved.id, 'submit');
      router.push('/tai-khoan/tin-dang?da-gui=1');
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'LISTING_INCOMPLETE') {
        const missing = caught.details.map((field) => MISSING_FIELDS[field]).filter(Boolean);
        setStatus({
          tone: 'error',
          text: (
            <>
              Tin còn thiếu:{' '}
              {missing.map((field, index) => (
                <span key={field.label}>
                  {index > 0 ? ', ' : ''}
                  <button type="button" className="font-semibold underline" onClick={() => setStep(field.step)}>
                    {field.label}
                  </button>
                </span>
              ))}
              .
            </>
          ),
        });
      } else {
        setStatus({ tone: 'error', text: errorMessage(caught) });
      }
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <p className="py-12 text-center text-base text-slate-500" role="status">
        Đang tải…
      </p>
    );
  }
  if (listingId && !detail) return <Alert>{status?.text ?? 'Không tìm thấy tin đăng.'}</Alert>;

  const category = categories.find((item) => item.id === form.categoryId);
  const priceUnitLabel = form.transactionType === 'RENT' ? 'VNĐ/tháng' : 'VNĐ';
  const provinces = children.get('') ?? [];
  const districts = form.provinceId ? (children.get(form.provinceId) ?? []) : [];
  const wards = form.districtId ? (children.get(form.districtId) ?? []) : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl text-[#0f172a] sm:text-4xl">{detail ? 'Sửa tin đăng' : 'Đăng tin mới'}</h1>
          {detail ? (
            <p className="mt-2 text-base text-slate-600">
              <span className={`mr-2 rounded px-2 py-0.5 text-sm font-semibold ${STATUS_LABELS[detail.status].tone}`}>
                {STATUS_LABELS[detail.status].label}
              </span>
              Phiên bản {detail.workingRevision.revisionNumber}
            </p>
          ) : null}
        </div>
        <Link href="/tai-khoan/tin-dang" className="text-base font-semibold text-[#b39264] hover:text-[#0d1927]">
          ← Tin đăng của tôi
        </Link>
      </div>

      <ol className="grid grid-cols-5 gap-2" aria-label="Các bước đăng tin">
        {STEPS.map((label, index) => {
          const number = index + 1;
          const reachable = detail !== null || number <= step;
          return (
            <li key={label}>
              <button
                type="button"
                disabled={!reachable || saving}
                onClick={() => setStep(number)}
                aria-current={number === step ? 'step' : undefined}
                className="w-full text-left disabled:cursor-not-allowed"
              >
                <span className={`block h-1.5 rounded ${number <= step ? 'bg-[#b39264]' : 'bg-slate-200'}`} />
                <span className={`mt-2 block text-xs sm:text-sm ${number === step ? 'font-semibold text-[#0f172a]' : 'text-slate-500'}`}>
                  <span className="sm:hidden">{number}</span>
                  <span className="hidden sm:inline">
                    {number}. {label}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      {detail?.latestFeedback && detail.latestFeedback.decision !== 'APPROVED' ? (
        <Alert tone="info">
          <strong>Phản hồi kiểm duyệt (phiên bản {detail.latestFeedback.revisionNumber}):</strong>{' '}
          {detail.latestFeedback.memberFeedback ?? 'Vui lòng kiểm tra lại nội dung tin.'}
        </Alert>
      ) : null}
      {detail?.publishedRevision && !locked ? (
        <Alert tone="info">Tin đang có bản công khai. Bản chỉnh sửa chỉ thay thế bản công khai sau khi được duyệt.</Alert>
      ) : null}
      {locked ? <Alert tone="info">Tin đang chờ duyệt nên tạm thời chưa sửa được.</Alert> : null}
      {status ? <Alert tone={status.tone}>{status.text}</Alert> : null}

      <fieldset disabled={locked || saving} className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <legend className="sr-only">{STEPS[step - 1]}</legend>

        {step === 1 ? (
          <div className="space-y-6">
            <div>
              <h2 className="mb-3 text-lg font-semibold text-[#0f172a]">Hình thức</h2>
              <div className="grid grid-cols-2 gap-3 sm:max-w-md">
                {(['SALE', 'RENT'] as const).map((type) => (
                  <label
                    key={type}
                    className={`flex min-h-[48px] cursor-pointer items-center justify-center rounded-lg border text-base font-semibold ${
                      form.transactionType === type ? 'border-[#0d1927] bg-[#0d1927] text-white' : 'border-slate-300'
                    } ${detail ? 'cursor-not-allowed opacity-70' : ''}`}
                  >
                    <input
                      type="radio"
                      name="transactionType"
                      className="sr-only"
                      checked={form.transactionType === type}
                      disabled={detail !== null}
                      onChange={() => {
                        set('transactionType', type);
                        const current = categories.find((item) => item.id === form.categoryId);
                        if (current && !current.allowedTransactionTypes.includes(type)) set('categoryId', '');
                      }}
                    />
                    {type === 'SALE' ? 'Bán' : 'Cho thuê'}
                  </label>
                ))}
              </div>
              {detail ? <p className="mt-2 text-sm text-slate-500">Không đổi được hình thức sau khi đã tạo tin.</p> : null}
            </div>
            <div>
              <h2 className="mb-3 text-lg font-semibold text-[#0f172a]">Loại bất động sản</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {categories
                  .filter((item) => item.allowedTransactionTypes.includes(form.transactionType))
                  .map((item) => (
                    <label
                      key={item.id}
                      className={`flex min-h-[48px] cursor-pointer items-center gap-3 rounded-lg border px-4 ${
                        form.categoryId === item.id ? 'border-[#b39264] bg-[#faf6f0]' : 'border-slate-200'
                      }`}
                    >
                      <input
                        type="radio"
                        name="categoryId"
                        checked={form.categoryId === item.id}
                        onChange={() => set('categoryId', item.id)}
                        className="h-5 w-5 accent-[#0d1927]"
                      />
                      <span className="text-base text-[#0f172a]">{item.name}</span>
                    </label>
                  ))}
              </div>
              {errors.categoryId ? (
                <p className="mt-2 text-sm text-red-700" role="alert">
                  {errors.categoryId}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-3">
              <Select
                label="Tỉnh/Thành phố"
                value={form.provinceId}
                options={provinces}
                error={errors.provinceId}
                onChange={(value) => {
                  set('provinceId', value);
                  set('districtId', '');
                  set('wardId', '');
                }}
              />
              <Select
                label="Quận/Huyện"
                value={form.districtId}
                options={districts}
                optional
                onChange={(value) => {
                  set('districtId', value);
                  set('wardId', '');
                }}
              />
              <Select label="Phường/Xã" value={form.wardId} options={wards} optional onChange={(value) => set('wardId', value)} />
            </div>
            <TextField
              label="Khu vực hiển thị công khai"
              hint="Tên đường, khu dân cư — không ghi số nhà. Ví dụ: Đường Lê Lợi, Phường Bến Nghé."
              value={form.publicAddress}
              maxLength={255}
              onChange={(event) => set('publicAddress', event.target.value)}
              error={errors.publicAddress}
            />
            <TextField
              label="Địa chỉ chính xác (không công khai)"
              hint="Số nhà, hẻm. Chỉ bạn và nhân viên doanh nghiệp thấy."
              value={form.fullAddress}
              maxLength={500}
              onChange={(event) => set('fullAddress', event.target.value)}
              error={errors.fullAddress}
            />
            <div>
              <h2 className="mb-3 text-lg font-semibold text-[#0f172a]">Vị trí trên bản đồ</h2>
              <LocationPicker
                api={api}
                value={form.pin}
                visibility={form.locationVisibility}
                onChange={(pin) => set('pin', pin)}
                onVisibilityChange={(value) => set('locationVisibility', value)}
                error={errors.location}
              />
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="space-y-5">
            <TextField
              label="Tiêu đề"
              value={form.title}
              maxLength={150}
              onChange={(event) => set('title', event.target.value)}
              error={errors.title}
              hint={`${form.title.trim().length}/150 ký tự`}
            />
            <TextArea
              label="Mô tả"
              value={form.description}
              maxLength={10_000}
              rows={7}
              onChange={(value) => set('description', value)}
              error={errors.description}
              hint="Không ghi số điện thoại, email, Zalo trong mô tả — tin sẽ bị từ chối."
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <TextField
                  label={`Giá (${priceUnitLabel})`}
                  inputMode="numeric"
                  value={form.price}
                  onChange={(event) => set('price', event.target.value.replace(/[^\d]/g, ''))}
                  error={errors.price}
                  hint={form.price ? formatPrice(Number(form.price), form.transactionType === 'RENT') : undefined}
                />
                <label className="mt-2 flex min-h-[44px] items-center gap-3 text-base text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.isNegotiable}
                    onChange={(event) => set('isNegotiable', event.target.checked)}
                    className="h-5 w-5 accent-[#0d1927]"
                  />
                  Giá thỏa thuận
                </label>
              </div>
              <TextField
                label="Diện tích (m²)"
                inputMode="decimal"
                value={form.area}
                onChange={(event) => set('area', event.target.value)}
                error={errors.area}
              />
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <TextField label="Phòng ngủ" inputMode="numeric" value={form.bedrooms} onChange={(event) => set('bedrooms', event.target.value)} error={errors.bedrooms} />
              <TextField label="Phòng tắm" inputMode="numeric" value={form.bathrooms} onChange={(event) => set('bathrooms', event.target.value)} error={errors.bathrooms} />
              <TextField label="Số tầng" inputMode="numeric" value={form.floors} onChange={(event) => set('floors', event.target.value)} error={errors.floors} />
              <TextField label="Mặt tiền (m)" inputMode="decimal" value={form.frontage} onChange={(event) => set('frontage', event.target.value)} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label="Pháp lý"
                value={form.legalStatus}
                options={Object.entries(LEGAL_LABELS).map(([id, name]) => ({ id, name }))}
                error={errors.legalStatus}
                onChange={(value) => set('legalStatus', value as LegalStatus | '')}
              />
              <Select
                label="Hướng nhà"
                value={form.direction}
                optional
                options={Object.entries(DIRECTION_LABELS).map(([id, name]) => ({ id, name }))}
                onChange={(value) => set('direction', value as Direction | '')}
              />
            </div>
          </div>
        ) : null}

        {step === 4 && detail ? (
          <PhotoManager
            api={api}
            listingId={detail.id}
            pool={pool}
            selected={form.mediaIds}
            onPoolChange={setPool}
            onSelectedChange={(ids) => set('mediaIds', ids)}
            error={errors.mediaIds}
          />
        ) : null}

        {step === 5 ? (
          <div className="space-y-6">
            <Alert tone="info">
              Thông tin chủ nhà chỉ dùng nội bộ để doanh nghiệp liên hệ xác minh. Không bao giờ hiển thị trên trang công khai.
            </Alert>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Tên chủ nhà" value={form.ownerName} maxLength={100} onChange={(event) => set('ownerName', event.target.value)} error={errors.ownerName} />
              <TextField
                label="Số điện thoại chủ nhà"
                type="tel"
                inputMode="tel"
                value={form.ownerPhone}
                maxLength={20}
                onChange={(event) => set('ownerPhone', event.target.value)}
                error={errors.ownerPhone}
              />
            </div>
            <TextArea label="Lịch xem nhà (tùy chọn)" value={form.viewingNote} maxLength={500} rows={2} onChange={(value) => set('viewingNote', value)} />
            <TextArea label="Ghi chú cho nhân viên (tùy chọn)" value={form.noteForStaff} maxLength={1000} rows={3} onChange={(value) => set('noteForStaff', value)} />
            <Preview form={form} pool={pool} categoryName={category?.name ?? ''} locations={locations} />
          </div>
        ) : null}
      </fieldset>

      {!locked ? (
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
          <button
            type="button"
            onClick={() => setStep((current) => Math.max(current - 1, 1))}
            disabled={step === 1 || saving}
            className="min-h-[48px] rounded-lg border border-slate-300 px-6 text-base font-semibold text-[#0f172a] hover:bg-slate-50 disabled:opacity-40"
          >
            Quay lại
          </button>
          <div className="flex flex-col gap-3 sm:flex-row">
            {detail || step >= 2 ? (
              <button
                type="button"
                onClick={() => void saveDraft()}
                disabled={saving}
                className="min-h-[48px] rounded-lg border border-[#b39264] px-6 text-base font-semibold text-[#0d1927] hover:bg-[#faf6f0] disabled:opacity-60"
              >
                Lưu nháp
              </button>
            ) : null}
            {step < 5 ? (
              <button
                type="button"
                onClick={() => void next()}
                disabled={saving}
                className="min-h-[48px] rounded-lg bg-[#0d1927] px-8 text-base font-semibold text-white hover:bg-[#142232] disabled:opacity-60"
              >
                {saving ? 'Đang lưu…' : 'Tiếp tục'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void submit()}
                disabled={saving}
                className="min-h-[48px] rounded-lg bg-[#0d1927] px-8 text-base font-semibold text-white hover:bg-[#142232] disabled:opacity-60"
              >
                {saving ? 'Đang gửi…' : 'Gửi duyệt'}
              </button>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

async function fetchLevel(level: 'DISTRICT' | 'WARD'): Promise<LocationOption[]> {
  const response = await fetch(`/api/v1/locations?level=${level}`);
  if (!response.ok) return [];
  return ((await response.json()) as { locations: LocationOption[] }).locations;
}

function Select({
  label,
  value,
  options,
  onChange,
  error,
  optional,
}: {
  label: string;
  value: string;
  options: { id: string; name: string }[];
  onChange: (value: string) => void;
  error?: string;
  optional?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-semibold text-[#0f172a]">
        {label}
        {optional ? <span className="font-normal text-slate-500"> (tùy chọn)</span> : null}
      </span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={options.length === 0}
        aria-invalid={error ? true : undefined}
        className={`block min-h-[48px] w-full rounded-lg border bg-white px-3 text-base focus:border-[#b39264] focus:outline-none focus:ring-2 focus:ring-[#c5a880] disabled:bg-slate-100 ${
          error ? 'border-red-600' : 'border-slate-300'
        }`}
      >
        <option value="">{options.length === 0 ? 'Không có lựa chọn' : '— Chọn —'}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </select>
      {error ? (
        <span className="mt-1.5 block text-sm text-red-700" role="alert">
          {error}
        </span>
      ) : null}
    </label>
  );
}

function TextArea({
  label,
  value,
  onChange,
  error,
  hint,
  rows,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  rows: number;
  maxLength: number;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-semibold text-[#0f172a]">{label}</span>
      <textarea
        value={value}
        rows={rows}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        className={`block w-full rounded-lg border bg-white px-4 py-3 text-base focus:border-[#b39264] focus:outline-none focus:ring-2 focus:ring-[#c5a880] ${
          error ? 'border-red-600' : 'border-slate-300'
        }`}
      />
      {error ? (
        <span className="mt-1.5 block text-sm text-red-700" role="alert">
          {error}
        </span>
      ) : hint ? (
        <span className="mt-1.5 block text-sm text-slate-500">{hint}</span>
      ) : null}
    </label>
  );
}

/** Xem trước phần khách hàng sẽ thấy (không gồm thông tin chủ nhà và địa chỉ chính xác). */
function Preview({
  form,
  pool,
  categoryName,
  locations,
}: {
  form: FormState;
  pool: MediaView[];
  categoryName: string;
  locations: LocationOption[];
}) {
  const byId = new Map(pool.map((media) => [media.id, media]));
  const cover = form.mediaIds[0] ? byId.get(form.mediaIds[0]) : undefined;
  const area = locationIdOf(form)
    ? chainOf(locationIdOf(form), locations)
        .reverse()
        .map((location) => location.name)
        .join(', ')
    : '';
  return (
    <section aria-label="Xem trước tin công khai">
      <h2 className="mb-3 text-lg font-semibold text-[#0f172a]">Xem trước tin công khai</h2>
      <article className="overflow-hidden rounded-xl border border-slate-200 sm:flex">
        <div className="aspect-[4/3] bg-slate-100 sm:w-72 sm:shrink-0">
          {cover?.url ? (
            // eslint-disable-next-line @next/next/no-img-element -- URL ký tạm thời.
            <img src={cover.url} alt="Ảnh bìa" className="h-full w-full object-cover" />
          ) : (
            <span className="flex h-full items-center justify-center text-sm text-slate-400">Chưa có ảnh bìa</span>
          )}
        </div>
        <div className="space-y-2 p-5">
          <p className="text-sm uppercase tracking-wide text-[#b39264]">
            {form.transactionType === 'RENT' ? 'Cho thuê' : 'Bán'} · {categoryName}
          </p>
          <h3 className="font-serif text-2xl text-[#0f172a]">{form.title || 'Tiêu đề tin'}</h3>
          <p className="text-xl font-semibold text-[#0d1927]">
            {form.isNegotiable && !form.price ? 'Thỏa thuận' : formatPrice(number(form.price), form.transactionType === 'RENT')}
            {form.area ? <span className="ml-3 text-base font-normal text-slate-600">{number(form.area)?.toLocaleString('vi-VN')} m²</span> : null}
          </p>
          <p className="text-base text-slate-600">{[form.publicAddress, area].filter(Boolean).join(' · ')}</p>
          <p className="text-sm text-slate-500">
            {form.mediaIds.length} ảnh · Bản đồ: {form.locationVisibility === 'EXACT' ? 'vị trí chính xác' : 'vị trí gần đúng (~300 m)'}
          </p>
          <p className="line-clamp-3 whitespace-pre-line text-base text-slate-700">{form.description}</p>
        </div>
      </article>
    </section>
  );
}
