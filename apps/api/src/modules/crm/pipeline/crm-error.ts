import { HttpException, HttpStatus } from '@nestjs/common';

const ERRORS = {
  LEAD_NOT_FOUND: { status: HttpStatus.NOT_FOUND, message: 'Lead not found' },
  LEAD_CLOSED: { status: HttpStatus.CONFLICT, message: 'The lead is closed' },
  LEAD_CONFLICT: { status: HttpStatus.CONFLICT, message: 'The lead was changed by someone else, reload and retry' },
  LEAD_TRANSITION_NOT_ALLOWED: { status: HttpStatus.CONFLICT, message: 'This status change is not allowed' },
  LOST_REASON_REQUIRED: { status: HttpStatus.BAD_REQUEST, message: 'A reason is required to mark the lead as lost' },
  ASSIGNEE_NOT_STAFF: { status: HttpStatus.UNPROCESSABLE_ENTITY, message: 'The assignee must be an active staff member' },
  STAFF_SELF_ONLY: { status: HttpStatus.FORBIDDEN, message: 'You can only schedule for yourself' },
  LISTING_NOT_FOUND: { status: HttpStatus.UNPROCESSABLE_ENTITY, message: 'Listing not found' },
  APPOINTMENT_NOT_FOUND: { status: HttpStatus.NOT_FOUND, message: 'Appointment not found' },
  APPOINTMENT_NOT_EDITABLE: { status: HttpStatus.CONFLICT, message: 'Only scheduled appointments can be changed' },
  APPOINTMENT_IN_PAST: { status: HttpStatus.UNPROCESSABLE_ENTITY, message: 'The appointment time must be in the future' },
  OUTCOME_REQUIRED: { status: HttpStatus.BAD_REQUEST, message: 'Record the outcome when completing an appointment' },
  DEAL_NOT_FOUND: { status: HttpStatus.NOT_FOUND, message: 'Deal not found' },
  DEAL_TRANSITION_NOT_ALLOWED: { status: HttpStatus.CONFLICT, message: 'This deal status change is not allowed' },
} as const;

export type CrmErrorCode = keyof typeof ERRORS;

export class CrmError extends HttpException {
  constructor(
    readonly code: CrmErrorCode,
    details?: string[],
  ) {
    const { status, message } = ERRORS[code];
    super({ code, message, ...(details ? { details } : {}) }, status);
  }
}
