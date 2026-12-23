import { z } from 'zod';
import { emailField, LEAD_SOURCES, LEAD_STATUSES, optionalText, phoneField } from '../leads/lead.schemas.js';
import { APPOINTMENT_STATUSES, DEAL_STATUSES } from './pipeline.types.js';

const page = {
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
};

/** Số tiền VND: số nguyên dương, tối đa 1.000.000 tỷ. */
const money = z.number().int().min(0).max(1_000_000_000_000_000);

export const leadListQuerySchema = z.strictObject({
  q: z.string().trim().min(1).max(100).optional(),
  status: z.enum(LEAD_STATUSES).optional(),
  source: z.enum(LEAD_SOURCES).optional(),
  assigneeId: z.union([z.uuid(), z.literal('none')]).optional(),
  ...page,
});

export const boardQuerySchema = z.strictObject({ assigneeId: z.uuid().optional() });

export const manualLeadSchema = z.strictObject({
  fullName: z.string().trim().min(1).max(100),
  phone: phoneField,
  email: emailField,
  listingId: z.uuid().optional(),
  interest: optionalText(255),
  preferredSchedule: optionalText(120),
  message: optionalText(2000),
  assigneeId: z.uuid().optional(),
});

export const assignSchema = z.strictObject({ assigneeId: z.uuid().nullable() });

export const statusSchema = z.strictObject({
  status: z.enum(LEAD_STATUSES),
  note: optionalText(1000),
  lostReason: optionalText(255),
});

export const activitySchema = z.strictObject({
  type: z.enum(['NOTE', 'CALL']),
  body: z.string().trim().min(2).max(2000),
});

export const appointmentCreateSchema = z.strictObject({
  scheduledAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
  durationMinutes: z.number().int().min(15).max(480).optional(),
  location: z.string().trim().min(3).max(255),
  listingId: z.uuid().nullable().optional(),
  staffId: z.uuid().optional(),
  note: optionalText(1000),
});

export const appointmentUpdateSchema = z
  .strictObject({
    status: z.enum(APPOINTMENT_STATUSES).optional(),
    outcome: optionalText(1000),
    scheduledAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value)).optional(),
    durationMinutes: z.number().int().min(15).max(480).optional(),
    location: z.string().trim().min(3).max(255).optional(),
    note: optionalText(1000),
    staffId: z.uuid().optional(),
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), { message: 'no changes' });

export const appointmentListQuerySchema = z.strictObject({
  from: z.iso.datetime({ offset: true }).transform((value) => new Date(value)).optional(),
  to: z.iso.datetime({ offset: true }).transform((value) => new Date(value)).optional(),
  staffId: z.uuid().optional(),
  status: z.enum(APPOINTMENT_STATUSES).optional(),
  ...page,
});

export const dealCreateSchema = z
  .strictObject({
    transactionType: z.enum(['SALE', 'RENT']),
    agreedPrice: money.min(1),
    depositAmount: money.optional(),
    commissionAmount: money.optional(),
    listingId: z.uuid().nullable().optional(),
    note: optionalText(1000),
  })
  .refine((value) => value.depositAmount === undefined || value.depositAmount <= value.agreedPrice, {
    message: 'deposit cannot exceed the agreed price',
    path: ['depositAmount'],
  })
  .refine((value) => value.commissionAmount === undefined || value.commissionAmount <= value.agreedPrice, {
    message: 'commission cannot exceed the agreed price',
    path: ['commissionAmount'],
  });

export const dealUpdateSchema = z.strictObject({
  status: z.enum(DEAL_STATUSES),
  note: optionalText(1000),
});

export const dealListQuerySchema = z.strictObject({
  status: z.enum(DEAL_STATUSES).optional(),
  staffId: z.uuid().optional(),
  ...page,
});

export const statsQuerySchema = z.strictObject({ days: z.coerce.number().int().min(7).max(365).default(30) });
