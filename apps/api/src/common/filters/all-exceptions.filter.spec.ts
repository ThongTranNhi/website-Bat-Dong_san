import {
  type ArgumentsHost,
  BadRequestException,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { HttpAdapterHost } from '@nestjs/core';
import { AuthError } from '../../modules/identity/shared/auth-error.js';
import { AllExceptionsFilter } from './all-exceptions.filter.js';

function createHarness() {
  const reply = vi.fn();
  const filter = new AllExceptionsFilter({
    httpAdapter: { reply },
  } as unknown as HttpAdapterHost);
  const host = {
    switchToHttp: () => ({
      getRequest: () => ({ originalUrl: '/api/v1/test', url: '/api/v1/test' }),
      getResponse: () => ({ locals: { requestId: 'req-12345678' } }),
    }),
  } as unknown as ArgumentsHost;
  const body = () => reply.mock.calls[0][1] as Record<string, unknown>;
  return { filter, host, reply, body };
}

/** Lỗi giống lỗi Prisma thật: thông điệp chứa host:port của database. */
class FakePrismaError extends Error {
  readonly code = 'P1001';
  constructor() {
    super("Can't reach database server at db.internal.example.test:5432");
    this.name = 'PrismaClientKnownRequestError';
  }
}

describe('AllExceptionsFilter', () => {
  let logged: string[];

  beforeEach(() => {
    logged = [];
    vi.spyOn(Logger.prototype, 'error').mockImplementation(
      (message: unknown) => {
        logged.push(String(message));
      },
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('giữ mã lỗi AuthError và dùng nhãn lỗi HTTP chuẩn', () => {
    const { filter, host, reply, body } = createHarness();
    filter.catch(new AuthError('AUTH_INVALID_CREDENTIALS'), host);

    expect(reply.mock.calls[0][2]).toBe(401);
    expect(body()).toMatchObject({
      statusCode: 401,
      error: 'Unauthorized',
      code: 'AUTH_INVALID_CREDENTIALS',
      message: 'Invalid login credentials',
      requestId: 'req-12345678',
      path: '/api/v1/test',
    });
  });

  it('dùng nhãn chuẩn cho HttpException khác', () => {
    const { filter, host, body } = createHarness();
    filter.catch(new NotFoundException(), host);
    expect(body()).toMatchObject({ statusCode: 404, error: 'Not Found' });
  });

  it('chỉ trả details an toàn cho lỗi 4xx; lỗi 5xx không bao giờ có details', () => {
    const clientError = createHarness();
    clientError.filter.catch(
      new UnprocessableEntityException({
        code: 'X',
        message: 'm',
        details: ['title'],
      }),
      clientError.host,
    );
    expect(clientError.body()).toMatchObject({
      statusCode: 422,
      details: ['title'],
    });

    const serverError = createHarness();
    serverError.filter.catch(
      new InternalServerErrorException({
        message: 'boom',
        details: ['db.internal.example.test'],
      }),
      serverError.host,
    );
    expect(serverError.body()).not.toHaveProperty('details');

    const unsafe = createHarness();
    unsafe.filter.catch(
      new BadRequestException({ message: 'm', details: [{ sql: 'SELECT 1' }] }),
      unsafe.host,
    );
    expect(unsafe.body()).not.toHaveProperty('details');
  });

  it('mất kết nối database (Prisma P1001): 503 SERVICE_UNAVAILABLE, chỉ ghi loại + mã lỗi, không ghi host của driver', () => {
    const { filter, host, body } = createHarness();
    filter.catch(new FakePrismaError(), host);

    expect(body()).toMatchObject({
      statusCode: 503,
      code: 'SERVICE_UNAVAILABLE',
      message: 'Service temporarily unavailable, please try again shortly',
    });
    expect(JSON.stringify(body())).not.toContain('db.internal.example.test');
    expect(logged).toHaveLength(1);
    expect(logged[0]).toContain('PrismaClientKnownRequestError');
    expect(logged[0]).toContain('P1001');
    expect(logged[0]).not.toContain('db.internal.example.test');
  });

  it('lỗi Prisma khác (không phải mất kết nối): vẫn 500 chung', () => {
    const { filter, host, body } = createHarness();
    const error = Object.assign(new Error('Unique constraint failed'), { name: 'PrismaClientKnownRequestError', code: 'P2002' });
    filter.catch(error, host);
    expect(body()).toMatchObject({ statusCode: 500, message: 'Internal server error' });
  });

  it('lỗi khác: che connection string trong log', () => {
    const { filter, host } = createHarness();
    filter.catch(
      new Error('failed postgresql://u:secret@db.example.test:5432/postgres'),
      host,
    );
    expect(logged[0]).not.toContain('secret');
    expect(logged[0]).toContain('postgresql://[REDACTED]');
  });
});
