import { z } from 'zod';
import { paginationFields } from '../shared/pagination.js';
import {
  DIRECTIONS,
  LEGAL_STATUSES,
  LOCATION_VISIBILITIES,
  MEMBER_LISTING_STATUSES,
  TRANSACTION_TYPES,
} from '../shared/listing-types.js';
import { MAX_PHOTOS } from './listing-content.js';
import { PUBLIC_LISTING_SORTS } from './public-listings.query.js';

// Schema request dùng z.strictObject: field lạ (memberId, status, ...) bị từ chối với 400.
// memberId không bao giờ đến từ request; luôn lấy từ người dùng đã xác thực.

const MAX_PRICE = 1_000_000_000_000_000;
const optionalText = (max: number) =>
  z.string().trim().min(1).max(max).nullable().optional();

/** Trường nội dung tin; tất cả tùy chọn khi soạn nháp, `null` để xóa giá trị. */
const contentFields = {
  title: z.string().trim().min(5).max(150).nullable().optional(),
  description: optionalText(10_000),
  priceAmount: z.number().int().min(0).max(MAX_PRICE).nullable().optional(),
  isNegotiable: z.boolean().optional(),
  publicAddress: optionalText(255),
  area: z.number().positive().max(1_000_000_000).nullable().optional(),
  bedrooms: z.number().int().min(0).max(200).nullable().optional(),
  bathrooms: z.number().int().min(0).max(200).nullable().optional(),
  floors: z.number().int().min(0).max(200).nullable().optional(),
  frontage: z.number().positive().max(10_000).nullable().optional(),
  direction: z.enum(DIRECTIONS).nullable().optional(),
  legalStatus: z.enum(LEGAL_STATUSES).nullable().optional(),
  /** Thứ tự ảnh (id trong kho ảnh của tin); phần tử đầu là ảnh đại diện. */
  mediaIds: z
    .array(z.uuid())
    .max(MAX_PHOTOS)
    .refine((ids) => new Set(ids).size === ids.length, {
      message: 'Duplicate image',
    })
    .optional(),
  locationVisibility: z.enum(LOCATION_VISIBILITIES).optional(),
  fullAddress: optionalText(500),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  ownerName: optionalText(100),
  ownerPhone: z
    .string()
    .trim()
    .regex(/^\+?[0-9 .-]{8,20}$/, 'Invalid phone number')
    .nullable()
    .optional(),
  viewingNote: optionalText(500),
  noteForStaff: optionalText(1000),
};

export const createListingBodySchema = z.strictObject({
  transactionType: z.enum(TRANSACTION_TYPES),
  categoryId: z.uuid(),
  locationId: z.uuid(),
  ...contentFields,
});

export const updateListingBodySchema = z
  .strictObject({
    categoryId: z.uuid().optional(),
    locationId: z.uuid().optional(),
    ...contentFields,
  })
  .refine((body) => Object.keys(body).length > 0, {
    message: 'At least one field is required',
  });

export const memberListingQuerySchema = z.strictObject({
  status: z.enum(MEMBER_LISTING_STATUSES).optional(),
  ...paginationFields,
});

const queryNumber = z.coerce.number().min(0);

export const publicListingQuerySchema = z
  .strictObject({
    category: z
      .string()
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
      .max(80)
      .optional(),
    /** Nhóm danh mục theo slug của website: ban, thue, du-an. */
    group: z.enum(['ban', 'thue', 'du-an']).optional(),
    locationId: z.uuid().optional(),
    transactionType: z.enum(TRANSACTION_TYPES).optional(),
    minPrice: queryNumber.max(MAX_PRICE).optional(),
    maxPrice: queryNumber.max(MAX_PRICE).optional(),
    minArea: queryNumber.optional(),
    maxArea: queryNumber.optional(),
    sort: z.enum(PUBLIC_LISTING_SORTS).default('newest'),
    ...paginationFields,
  })
  .refine(
    (query) =>
      query.minPrice === undefined ||
      query.maxPrice === undefined ||
      query.minPrice <= query.maxPrice,
    {
      message: 'minPrice must not exceed maxPrice',
    },
  )
  .refine(
    (query) =>
      query.minArea === undefined ||
      query.maxArea === undefined ||
      query.minArea <= query.maxArea,
    {
      message: 'minArea must not exceed maxArea',
    },
  );

export const publicSlugParamSchema = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  .max(160);

export type CreateListingBody = z.infer<typeof createListingBodySchema>;
export type UpdateListingBody = z.infer<typeof updateListingBodySchema>;
export type MemberListingQuery = z.infer<typeof memberListingQuerySchema>;
export type PublicListingQuery = z.infer<typeof publicListingQuerySchema>;
