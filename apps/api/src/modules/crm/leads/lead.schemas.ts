import { z } from 'zod';
import { normalizeVietnamesePhone } from './phone.js';

/** Nguồn khách gửi qua form công khai. */
export const PUBLIC_LEAD_SOURCES = ['CONSULTATION', 'VIEWING_REQUEST', 'PRICE_LIST'] as const;
/** Mọi nguồn, gồm MANUAL (nhân viên nhập tay, không nhận từ form công khai). */
export const LEAD_SOURCES = [...PUBLIC_LEAD_SOURCES, 'MANUAL'] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];

export const LEAD_STATUSES = [
  'NEW',
  'ASSIGNED',
  'CONTACTED',
  'QUALIFIED',
  'VIEWING_SCHEDULED',
  'NEGOTIATING',
  'WON',
  'LOST',
] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

/** Chuỗi rỗng hoặc chỉ có khoảng trắng được coi như không gửi. */
export function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value ? value : undefined));
}

export const phoneField = z
  .string()
  .max(30)
  .transform((value, context) => {
    const phone = normalizeVietnamesePhone(value);
    if (!phone) {
      context.addIssue({ code: 'custom', message: 'số điện thoại Việt Nam không hợp lệ' });
      return z.NEVER;
    }
    return phone;
  });

export const emailField = z
  .string()
  .trim()
  .max(254)
  .optional()
  .transform((value) => (value ? value.toLowerCase() : undefined))
  .pipe(z.email().optional());

/** Chỉ giữ đường dẫn của trang, bỏ query string và fragment (có thể chứa dữ liệu theo dõi). */
const pagePathField = z
  .string()
  .max(1000)
  .optional()
  .transform((value) => {
    if (!value) return undefined;
    const path = value.split(/[?#]/)[0] ?? '';
    return path.startsWith('/') ? path.slice(0, 300) : undefined;
  });

/**
 * Body form công khai. `z.strictObject` từ chối field lạ (chống mass assignment, ví dụ "status").
 * `website` là honeypot: người thật không thấy ô này nên luôn để trống.
 */
export const createLeadBodySchema = z.strictObject({
  source: z.enum(PUBLIC_LEAD_SOURCES),
  fullName: z.string().trim().min(1).max(100),
  phone: phoneField,
  email: emailField,
  listingSlug: z
    .string()
    .max(160)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    .optional(),
  interest: optionalText(255),
  preferredSchedule: optionalText(120),
  message: optionalText(2000),
  pagePath: pagePathField,
  consent: z.literal(true, { error: 'cần đồng ý chính sách bảo mật' }),
  consentVersion: z
    .string()
    .trim()
    .min(1)
    .max(20)
    .regex(/^[A-Za-z0-9._-]+$/),
  website: z.string().max(200).optional(),
});

export type CreateLeadBody = z.infer<typeof createLeadBodySchema>;

/** Giới hạn trang giống các danh sách khác của API (tối đa 50 bản ghi). */
export const MAX_LEADS_PAGE_SIZE = 50;

export const listLeadsQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_LEADS_PAGE_SIZE).default(20),
  status: z.enum(LEAD_STATUSES).optional(),
  source: z.enum(LEAD_SOURCES).optional(),
});

export type ListLeadsQuery = z.infer<typeof listLeadsQuerySchema>;

export const leadAcceptedResponseSchema = z.object({
  message: z.string(),
});
