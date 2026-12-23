import { HttpException, HttpStatus } from '@nestjs/common';

const ERRORS = {
  NOT_FOUND: { status: HttpStatus.NOT_FOUND, message: 'Not found' },
  ARTICLE_SLUG_TAKEN: { status: HttpStatus.CONFLICT, message: 'Another article already uses this slug' },
  ABUSE_REPORT_ALREADY_HANDLED: { status: HttpStatus.CONFLICT, message: 'The report has already been handled' },
  LISTING_NOT_REPORTABLE: { status: HttpStatus.NOT_FOUND, message: 'Listing not found' },
  SETTING_UNKNOWN: { status: HttpStatus.BAD_REQUEST, message: 'Unknown setting' },
  SETTING_INVALID: { status: HttpStatus.BAD_REQUEST, message: 'Invalid setting value' },
  NO_RECIPIENTS: { status: HttpStatus.UNPROCESSABLE_ENTITY, message: 'No active account matches the audience' },
} as const;

export type PlatformErrorCode = keyof typeof ERRORS;

export class PlatformError extends HttpException {
  constructor(
    readonly code: PlatformErrorCode,
    details?: string[],
  ) {
    const { status, message } = ERRORS[code];
    super({ code, message, ...(details ? { details } : {}) }, status);
  }
}
