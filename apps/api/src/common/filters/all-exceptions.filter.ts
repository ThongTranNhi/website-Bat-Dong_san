import { STATUS_CODES } from 'node:http';
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Inject,
  Logger,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { ThrottlerException } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { redactSecrets } from '../logging/redact.js';
import { getRequestId } from '../request-id/request-id.middleware.js';

interface ErrorSummary {
  statusCode: number;
  error: string;
  /** Mã lỗi ổn định cho frontend (ví dụ AUTH_INVALID_CREDENTIALS), nếu có. */
  code?: string;
  message: string | string[];
  /** Thông tin bổ sung an toàn (ví dụ tên trường còn thiếu); không chứa dữ liệu người dùng. */
  details?: string[];
}

/** Định dạng lỗi chung của toàn bộ API. */
export interface ErrorResponseBody extends ErrorSummary {
  requestId?: string;
  path: string;
  timestamp: string;
}

function isMessage(value: unknown): value is string | string[] {
  return (
    typeof value === 'string' ||
    (Array.isArray(value) && value.every((item) => typeof item === 'string'))
  );
}

function summarizeHttpException(exception: HttpException): ErrorSummary {
  const statusCode = exception.getStatus();
  const payload = exception.getResponse();
  const fallbackError = STATUS_CODES[statusCode] ?? 'Error';

  if (payload && typeof payload === 'object') {
    const { error, message, code, details } = payload as Record<
      string,
      unknown
    >;
    return {
      statusCode,
      error: typeof error === 'string' ? error : fallbackError,
      ...(typeof code === 'string' ? { code } : {}),
      message: isMessage(message) ? message : exception.message,
      // Chỉ lỗi phía client (4xx) mới được kèm details, và chỉ khi là danh sách chuỗi (tên trường).
      ...(statusCode < 500 &&
      Array.isArray(details) &&
      details.every((item) => typeof item === 'string')
        ? { details }
        : {}),
    };
  }
  return {
    statusCode,
    error: fallbackError,
    message: typeof payload === 'string' ? payload : exception.message,
  };
}

/**
 * Mô tả lỗi để ghi log. Lỗi Prisma/driver có thể chứa hostname, username hoặc câu SQL trong thông điệp,
 * nên chỉ ghi tên lớp và mã lỗi. Lỗi khác vẫn được che connection string.
 */
export function describeErrorForLog(exception: unknown): string {
  if (!(exception instanceof Error)) return 'Non-error value thrown';
  if (exception.name.startsWith('PrismaClient')) {
    const code = (exception as { code?: unknown }).code;
    return typeof code === 'string'
      ? `${exception.name} ${code}`
      : exception.name;
  }
  return redactSecrets(`${exception.name}: ${exception.message}`);
}

/** Rate limit chỉ áp dụng cho các endpoint xác thực; không trả thông điệp nội bộ của thư viện. */
const RATE_LIMITED: ErrorSummary = {
  statusCode: HttpStatus.TOO_MANY_REQUESTS,
  error: 'Too Many Requests',
  code: 'AUTH_RATE_LIMITED',
  message: 'Too many requests, please try again later',
};

/** Không kết nối được database (mất mạng, DB ngừng, hết kết nối trong pool): lỗi tạm thời, khách nên thử lại. */
const SERVICE_UNAVAILABLE: ErrorSummary = {
  statusCode: HttpStatus.SERVICE_UNAVAILABLE,
  error: 'Service Unavailable',
  code: 'SERVICE_UNAVAILABLE',
  message: 'Service temporarily unavailable, please try again shortly',
};

/**
 * Mã Prisma cho lỗi kết nối database: P1001 không tới được server, P1002 hết thời gian kết nối, P1008 hết thời gian
 * thao tác, P1017 server đóng kết nối, P2024 hết thời gian chờ kết nối trong pool.
 */
const DATABASE_UNAVAILABLE_CODES = new Set(['P1001', 'P1002', 'P1008', 'P1017', 'P2024']);

/** Lỗi do không kết nối được database (không phải lỗi dữ liệu hay lỗi code). */
export function isDatabaseUnavailable(exception: unknown): boolean {
  if (!(exception instanceof Error)) return false;
  if (exception.name === 'PrismaClientInitializationError') return true;
  const code = (exception as { code?: unknown }).code;
  return exception.name.startsWith('PrismaClient') && typeof code === 'string' && DATABASE_UNAVAILABLE_CODES.has(code);
}

const INTERNAL_ERROR: ErrorSummary = {
  statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
  error: 'Internal Server Error',
  message: 'Internal server error',
};

/**
 * Chuẩn hóa mọi lỗi về một định dạng. Lỗi không phải HttpException luôn trả 500 với thông điệp chung,
 * không lộ stack trace, câu lệnh SQL, hostname hay connection string.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(
    @Inject(HttpAdapterHost) private readonly httpAdapterHost: HttpAdapterHost,
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const request = context.getRequest<Request>();
    const response = context.getResponse<Response>();
    const requestId = getRequestId(response);

    let summary = INTERNAL_ERROR;
    if (exception instanceof ThrottlerException) {
      summary = RATE_LIMITED;
    } else if (exception instanceof HttpException) {
      summary = summarizeHttpException(exception);
    } else {
      if (isDatabaseUnavailable(exception)) summary = SERVICE_UNAVAILABLE;
      this.logger.error(
        `Unhandled error [requestId=${requestId ?? 'n/a'}] ${describeErrorForLog(exception)}`,
      );
    }

    const body: ErrorResponseBody = {
      ...summary,
      requestId,
      path: request.originalUrl ?? request.url,
      timestamp: new Date().toISOString(),
    };
    this.httpAdapterHost.httpAdapter.reply(response, body, summary.statusCode);
  }
}
