import { HttpException, HttpStatus } from '@nestjs/common';

const ERRORS = {
  LISTING_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    message: 'Listing not found',
  },
  PROJECT_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    message: 'Project not found',
  },
  REVISION_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    message: 'Revision not found',
  },
  LISTING_INVALID_STATE: {
    status: HttpStatus.CONFLICT,
    message: 'This action is not allowed in the current listing state',
  },
  REVISION_LOCKED: {
    status: HttpStatus.CONFLICT,
    message: 'A revision is awaiting review and cannot be changed',
  },
  REVISION_CONFLICT: {
    status: HttpStatus.CONFLICT,
    message: 'The listing was changed by another request, please retry',
  },
  LISTING_INCOMPLETE: {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    message: 'The listing is missing required fields',
  },
  CATEGORY_NOT_AVAILABLE: {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    message: 'Category does not exist or is inactive',
  },
  LOCATION_NOT_AVAILABLE: {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    message: 'Location does not exist or is inactive',
  },
  TRANSACTION_TYPE_NOT_ALLOWED: {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    message: 'The category does not allow this transaction type',
  },
  MODERATION_SELF_REVIEW: {
    status: HttpStatus.FORBIDDEN,
    message: 'Moderators cannot review their own listings',
  },
  MODERATION_CHECKLIST_INCOMPLETE: {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    message: 'Every checklist item must pass before approval',
  },
  MODERATION_ALREADY_DECIDED: {
    status: HttpStatus.CONFLICT,
    message: 'This revision has already been decided',
  },
} as const;

export type RealEstateErrorCode = keyof typeof ERRORS;

/** Lỗi nghiệp vụ Real Estate với mã ổn định. `details` chỉ chứa tên trường, không chứa dữ liệu người dùng. */
export class RealEstateError extends HttpException {
  constructor(
    readonly code: RealEstateErrorCode,
    details?: string[],
  ) {
    const { status, message } = ERRORS[code];
    super({ code, message, ...(details ? { details } : {}) }, status);
  }
}
