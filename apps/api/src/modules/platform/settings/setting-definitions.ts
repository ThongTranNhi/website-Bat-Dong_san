import { z } from 'zod';

/**
 * Danh sách cài đặt chỉnh được trên Admin. Khóa ngoài danh sách bị từ chối. Giá trị mặc định nằm trong code,
 * bảng app_settings chỉ lưu giá trị đã đổi. Không có giá trị mặc định bịa (thông tin doanh nghiệp để trống
 * cho tới khi doanh nghiệp nhập).
 */
const optionalText = (max: number) => z.string().trim().max(max).nullable();

export const SETTING_DEFINITIONS = {
  'company.hotline': {
    label: 'Hotline hiển thị trên website',
    group: 'Doanh nghiệp',
    public: true,
    schema: z.string().trim().regex(/^[0-9 .+()-]{8,20}$/).nullable(),
    defaultValue: '028 7302 3456' as string | null,
  },
  'company.email': {
    label: 'Email liên hệ của doanh nghiệp',
    group: 'Doanh nghiệp',
    public: true,
    schema: z.email().max(254).nullable(),
    defaultValue: null as string | null,
  },
  'company.address': {
    label: 'Địa chỉ văn phòng',
    group: 'Doanh nghiệp',
    public: true,
    schema: optionalText(255),
    defaultValue: null as string | null,
  },
  'company.working_hours': {
    label: 'Giờ làm việc',
    group: 'Doanh nghiệp',
    public: true,
    schema: optionalText(120),
    defaultValue: null as string | null,
  },
  'crm.lead_sla_hours': {
    label: 'Thời hạn liên hệ Lead mới (giờ)',
    group: 'CRM',
    public: false,
    schema: z.number().int().min(1).max(168),
    defaultValue: 24 as number,
  },
  'crm.default_appointment_minutes': {
    label: 'Thời lượng lịch hẹn mặc định (phút)',
    group: 'CRM',
    public: false,
    schema: z.number().int().min(15).max(480),
    defaultValue: 60 as number,
  },
} as const;

export type SettingKey = keyof typeof SETTING_DEFINITIONS;
export type SettingValue<K extends SettingKey> = (typeof SETTING_DEFINITIONS)[K]['defaultValue'];

export function isSettingKey(key: string): key is SettingKey {
  return Object.hasOwn(SETTING_DEFINITIONS, key);
}
