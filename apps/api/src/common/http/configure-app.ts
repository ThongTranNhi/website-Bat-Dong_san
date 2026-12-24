import { type INestApplication, StandardSchemaValidationPipe, VersioningType } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { AppConfig } from '../../config/env.js';
import { REQUEST_ID_HEADER, requestIdMiddleware } from '../request-id/request-id.middleware.js';
import { CSP_REPORT_CONTENT_TYPES } from '../../modules/platform/security/csp-report.js';
import { edgeProxyClientIp, noStoreByDefault } from './edge-proxy.js';

export const API_PREFIX = 'api';
export const SWAGGER_PATH = `${API_PREFIX}/docs`;

/**
 * Proxy được tin khi TRUST_PROXY=true: chỉ địa chỉ loopback và mạng riêng (load balancer nội bộ của Render, Nginx
 * cùng máy hoặc trong mạng Docker). Express đi từ phải sang trái trong X-Forwarded-For
 * và dừng ở địa chỉ công khai đầu tiên, nên khách không giả được IP bằng cách tự gửi header này.
 */
export const TRUSTED_PROXY_RANGES = 'loopback, linklocal, uniquelocal';

/**
 * Cấu hình HTTP dùng chung cho `main.ts` và e2e test, để test chạy đúng như ứng dụng thật:
 * prefix /api, version /v1, request ID, CORS, validation và Swagger.
 */
export function configureApp(app: INestApplication, config: AppConfig): void {
  // Sau Nginx: lấy IP client từ X-Forwarded-For của proxy tin cậy (rate limit, session, audit).
  // Không quảng bá framework phía server.
  (app as NestExpressApplication).disable('x-powered-by');
  if (config.trustProxy) (app as NestExpressApplication).set('trust proxy', TRUSTED_PROXY_RANGES);
  // IP khách do proxy tin cậy (apps/web trên Vercel) chuyển kèm; chạy trước mọi thứ đọc req.ip.
  app.use(edgeProxyClientIp(config.proxySharedSecret));
  app.use(noStoreByDefault);
  app.use(requestIdMiddleware);
  // Báo cáo CSP của trình duyệt không dùng application/json: đọc dạng text (tối đa 16 KB), controller tự parse.
  // Parser JSON mặc định của Nest giữ nguyên cho mọi route khác.
  (app as NestExpressApplication).useBodyParser('text', { type: CSP_REPORT_CONTENT_TYPES, limit: '16kb' });
  app.setGlobalPrefix(API_PREFIX);
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  // Chỉ kiểm tra tham số có khai báo `schema` (Zod hoặc thư viện Standard Schema khác).
  app.useGlobalPipes(new StandardSchemaValidationPipe());

  app.enableCors({
    origin: config.cors.origins,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization', REQUEST_ID_HEADER],
    exposedHeaders: [REQUEST_ID_HEADER],
    // Cần để trình duyệt gửi refresh token cookie. Chỉ an toàn vì origin là danh sách cố định, không wildcard.
    credentials: true,
  });

  if (config.swagger.enabled) {
    const document = new DocumentBuilder()
      .setTitle('Real Estate Marketplace API')
      .setDescription('NestJS API — nơi duy nhất truy cập database (Supabase PostgreSQL qua Prisma).')
      .setVersion('1')
      .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'Access token từ /auth/login hoặc /auth/refresh' })
      .addCookieAuth(config.auth.cookieName, { type: 'apiKey', in: 'cookie', description: 'Refresh token (HttpOnly). Trình duyệt tự gửi tới /api/v1/auth/*' }, 'refresh-cookie')
      .build();
    SwaggerModule.setup(SWAGGER_PATH, app, () => SwaggerModule.createDocument(app, document));
  }
}
