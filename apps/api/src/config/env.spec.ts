import { join } from 'node:path';
import { API_APP_ROOT } from './app-paths.js';
import { EnvValidationError, parseEnv } from './env.js';

const SECRET = 'S3cretPassw0rd'; // gitleaks:allow — mật khẩu giả cho test che chuỗi kết nối
const SUPABASE_URL = `postgresql://prisma:${SECRET}@pooler.example.test:5432/postgres?sslmode=require`;
const JWT_SECRET = 'unit-test-jwt-secret-with-more-than-32-bytes';

/** Bộ biến tối thiểu hợp lệ; từng test ghi đè phần cần kiểm tra. */
function baseEnv(overrides: Record<string, string | undefined> = {}): Record<string, string | undefined> {
  return { DATABASE_URL: SUPABASE_URL, JWT_ACCESS_SECRET: JWT_SECRET, ...overrides };
}

function captureError(source: Record<string, string | undefined>): EnvValidationError {
  try {
    parseEnv(source);
  } catch (error) {
    if (error instanceof EnvValidationError) return error;
    throw error;
  }
  throw new Error('parseEnv không throw');
}

describe('parseEnv', () => {
  it('đọc cấu hình hợp lệ với giá trị mặc định cho môi trường development', () => {
    const config = parseEnv(baseEnv());
    expect(config).toEqual({
      nodeEnv: 'development',
      port: 4000,
      trustProxy: false,
      demoMode: false,
      database: { url: SUPABASE_URL, sslCaPath: undefined },
      cors: { origins: ['http://localhost:3000', 'http://localhost:5173'] },
      swagger: { enabled: true },
      auth: {
        jwt: { secret: JWT_SECRET, ttlSeconds: 900, issuer: 'real-estate-api', audience: 'real-estate-platform' },
        refreshTokenTtlDays: 30,
        emailVerificationTtlMinutes: 30,
        passwordResetTtlMinutes: 30,
        cookieName: 'real_estate_refresh',
        rateLimits: {
          credentials: { ttlMs: 60_000, limit: 10 },
          refresh: { ttlMs: 60_000, limit: 30 },
          publicForm: { ttlMs: 600_000, limit: 5 },
        },
        otp: { ttlMinutes: 5, resendCooldownSeconds: 60, maxPerHour: 5, maxPerUserPerHour: 10, maxPerIpPerHour: 30, maxAttempts: 5, backgroundEmailForAnonymous: true },
        lockout: { maxFailedLogins: 5, lockMinutes: 15, failureFloorMs: 600 },
        shortSessionHours: 24,
      },
      sms: { provider: 'log' },
      email: {
        provider: 'log',
        from: { address: 'no-reply@localhost', name: 'Asteria Property' },
        dailyLimit: 90,
        monthlyLimit: 2900,
      },
      media: {
        driver: 'none',
        localDir: join(API_APP_ROOT, '.media'),
        maxUploadBytes: 10 * 1024 * 1024,
        maxPerListing: 60,
        minWidth: 600,
        minHeight: 400,
        signedUrlTtlSeconds: 3600,
      },
      geocoding: {
        provider: 'nominatim',
        baseUrl: 'https://nominatim.openstreetmap.org',
        userAgent: 'real-estate-platform/1.0 (listing geocoder)',
      },
    });
  });

  it('ảnh tin đăng: production mặc định tắt, cấm local; supabase cần URL và secret key', () => {
    const production = baseEnv({ NODE_ENV: 'production', CORS_ORIGINS: 'https://example.com' });
    expect(parseEnv(production).media.driver).toBe('none');
    expect(captureError({ ...production, MEDIA_STORAGE: 'local' }).problems).toContain(
      'MEDIA_STORAGE: không được dùng "local" ở production',
    );
    expect(captureError(baseEnv({ MEDIA_STORAGE: 'supabase' })).problems).toEqual([
      'SUPABASE_URL: bắt buộc khi MEDIA_STORAGE=supabase',
      'SUPABASE_SECRET_KEY: bắt buộc khi MEDIA_STORAGE=supabase',
    ]);
    const supabase = parseEnv(
      baseEnv({
        MEDIA_STORAGE: 'supabase',
        SUPABASE_URL: 'https://project.supabase.co/',
        SUPABASE_SECRET_KEY: 'unit-test-service-key',
      }),
    ).media.supabase;
    expect(supabase).toEqual({
      url: 'https://project.supabase.co',
      serviceKey: 'unit-test-service-key',
      bucket: 'listing-media',
    });
  });

  it('DEMO_MODE: mặc định tắt; bật được khi không có Resend / SMS (không cần RESEND_API_KEY)', () => {
    expect(parseEnv(baseEnv()).demoMode).toBe(false);
    const demo = parseEnv(baseEnv({ DEMO_MODE: 'true', EMAIL_PROVIDER: 'none', SMS_PROVIDER: 'none', RESEND_API_KEY: undefined }));
    expect(demo).toMatchObject({ demoMode: true, email: { provider: 'none' }, sms: { provider: 'none' } });
  });

  it('cổng: API_PORT, nếu không có thì PORT (Render), mặc định 4000', () => {
    expect(parseEnv(baseEnv()).port).toBe(4000);
    expect(parseEnv(baseEnv({ PORT: '10000' })).port).toBe(10000);
    expect(parseEnv(baseEnv({ PORT: '10000', API_PORT: '4100' })).port).toBe(4100);
    expect(parseEnv(baseEnv({ PORT: '' })).port).toBe(4000);
  });

  it('PROXY_SHARED_SECRET: tùy chọn, tối thiểu 32 byte, production không nhận giá trị mẫu', () => {
    expect(parseEnv(baseEnv()).proxySharedSecret).toBeUndefined();
    const secret = 'proxy-shared-secret-0123456789abcdef';
    expect(parseEnv(baseEnv({ PROXY_SHARED_SECRET: secret })).proxySharedSecret).toBe(secret);
    expect(captureError(baseEnv({ PROXY_SHARED_SECRET: 'short' })).problems).toContain('PROXY_SHARED_SECRET: tối thiểu 32 byte');
    const production = baseEnv({
      NODE_ENV: 'production',
      CORS_ORIGINS: 'https://example.test',
      PROXY_SHARED_SECRET: 'CHANGE_ME-proxy-shared-secret-0123456789',
    });
    expect(captureError(production).problems).toContain('PROXY_SHARED_SECRET: đang là giá trị mẫu, cần tạo khóa ngẫu nhiên');
    // Thông báo lỗi không bao giờ chứa giá trị bí mật.
    expect(captureError(baseEnv({ PROXY_SHARED_SECRET: 'short' })).problems.join(' ')).not.toContain('short');
  });

  it('bắt buộc DATABASE_URL', () => {
    expect(captureError({ JWT_ACCESS_SECRET: JWT_SECRET }).problems.join('\n')).toMatch(/DATABASE_URL/);
  });

  it('kiểm tra DIRECT_URL nếu được khai báo', () => {
    const error = captureError(baseEnv({ DIRECT_URL: `postgresql://prisma:${SECRET}@db.example.test:5432/postgres` }));
    expect(error.problems).toEqual(['DIRECT_URL: phải bật SSL bằng sslmode=require (hoặc verify-full)']);
  });

  it('production: bắt buộc SSL kể cả localhost, bắt buộc CORS_ORIGINS, tắt Swagger mặc định', () => {
    const error = captureError(baseEnv({ NODE_ENV: 'production', DATABASE_URL: 'postgresql://u:p@localhost:5432/db' }));
    expect(error.problems).toEqual(
      expect.arrayContaining([expect.stringMatching(/^DATABASE_URL: .*SSL/), 'CORS_ORIGINS: bắt buộc ở production']),
    );

    const config = parseEnv(baseEnv({ NODE_ENV: 'production', CORS_ORIGINS: 'https://app.example.test' }));
    expect(config.swagger.enabled).toBe(false);
    expect(config.cors.origins).toEqual(['https://app.example.test']);
  });

  it('production: từ chối bật Swagger, development vẫn cho phép', () => {
    const error = captureError(
      baseEnv({ NODE_ENV: 'production', CORS_ORIGINS: 'https://app.example.test', SWAGGER_ENABLED: 'true' }),
    );
    expect(error.problems).toContain('SWAGGER_ENABLED: không được bật ở production');

    expect(parseEnv(baseEnv({ SWAGGER_ENABLED: 'true' })).swagger.enabled).toBe(true);
  });

  it('SMS: production mặc định "none" (fail closed) và cấm ghi OTP ra log', () => {
    const production = { NODE_ENV: 'production', CORS_ORIGINS: 'https://app.example.test' };
    expect(parseEnv(baseEnv(production)).sms.provider).toBe('none');
    expect(captureError(baseEnv({ ...production, SMS_PROVIDER: 'log' })).problems).toContain(
      'SMS_PROVIDER: không được dùng "log" ở production',
    );
    expect(parseEnv(baseEnv({ SMS_PROVIDER: 'none' })).sms.provider).toBe('none');
  });

  it('Email: production mặc định "none", cấm "log"; resend cần khóa đúng dạng và EMAIL_FROM', () => {
    const production = { NODE_ENV: 'production', CORS_ORIGINS: 'https://app.example.test' };
    expect(parseEnv(baseEnv(production)).email.provider).toBe('none');
    expect(captureError(baseEnv({ ...production, EMAIL_PROVIDER: 'log' })).problems).toContain(
      'EMAIL_PROVIDER: không được dùng "log" ở production',
    );
    expect(captureError(baseEnv({ EMAIL_PROVIDER: 'resend' })).problems).toEqual(
      expect.arrayContaining([
        'RESEND_API_KEY: bắt buộc khi EMAIL_PROVIDER=resend',
        'EMAIL_FROM: bắt buộc khi EMAIL_PROVIDER=resend',
      ]),
    );
  });

  it('Email: giá trị rỗng chép từ .env.example được coi như không đặt', () => {
    const config = parseEnv(baseEnv({ EMAIL_PROVIDER: 'log', RESEND_API_KEY: '', EMAIL_FROM: '', EMAIL_SUPPORT_ADDRESS: '' }));
    expect(config.email.provider).toBe('log');
    expect(config.email.supportAddress).toBeUndefined();
  });

  it('Email: khóa Resend sai dạng bị từ chối và không bao giờ xuất hiện trong thông báo lỗi', () => {
    const secretLike = 'sk_live_khong-phai-khoa-resend-1234567890';
    const error = captureError(baseEnv({ EMAIL_PROVIDER: 'resend', RESEND_API_KEY: secretLike, EMAIL_FROM: 'otp@example.test' }));
    expect(error.problems).toContain('RESEND_API_KEY: sai định dạng (khóa Resend bắt đầu bằng "re_")');
    expect(error.message).not.toContain(secretLike);
  });

  it('Email: production không dùng địa chỉ thử @resend.dev; cấu hình hợp lệ được đọc đủ', () => {
    const key = 're_testOnlyKey_123456789';
    const production = { NODE_ENV: 'production', CORS_ORIGINS: 'https://app.example.test', EMAIL_PROVIDER: 'resend', RESEND_API_KEY: key };
    expect(captureError(baseEnv({ ...production, EMAIL_FROM: 'onboarding@resend.dev' })).problems).toContain(
      'EMAIL_FROM: production cần domain đã xác minh trên Resend, không dùng @resend.dev',
    );
    const config = parseEnv(baseEnv({ ...production, EMAIL_FROM: 'otp@mail.example.test', EMAIL_DAILY_LIMIT: '50' }));
    expect(config.email).toMatchObject({
      provider: 'resend',
      resend: { apiKey: key },
      from: { address: 'otp@mail.example.test', name: 'Asteria Property' },
      dailyLimit: 50,
      monthlyLimit: 2900,
    });
    expect(captureError(baseEnv({ EMAIL_DAILY_LIMIT: '500', EMAIL_MONTHLY_LIMIT: '100' })).problems).toContain(
      'EMAIL_DAILY_LIMIT: không được lớn hơn EMAIL_MONTHLY_LIMIT',
    );
  });

  it('từ chối origin CORS có đường dẫn hoặc không phải http(s)', () => {
    const error = captureError(baseEnv({ CORS_ORIGINS: 'https://app.example.test/path' }));
    expect(error.problems[0]).toMatch(/^CORS_ORIGINS/);
  });

  it('không bao giờ đưa connection string vào thông báo lỗi', () => {
    const error = captureError(
      baseEnv({ DATABASE_URL: `postgresql://prisma:${SECRET}@db.example.test:5432/postgres`, API_PORT: 'abc' }),
    );
    expect(error.message).not.toContain(SECRET);
    expect(error.message).not.toContain('db.example.test');
  });

  it('DATABASE_SSL_CA_PATH tương đối được resolve theo apps/api thành đường dẫn tuyệt đối', () => {
    const config = parseEnv(baseEnv({ DATABASE_SSL_CA_PATH: './package.json' }));
    expect(config.database.sslCaPath).toBe(join(API_APP_ROOT, 'package.json'));
  });

  it('DATABASE_SSL_CA_PATH trỏ tới file không tồn tại bị từ chối', () => {
    const error = captureError(baseEnv({ DATABASE_SSL_CA_PATH: './certs/does-not-exist.crt' }));
    expect(error.problems).toEqual(['DATABASE_SSL_CA_PATH: không tìm thấy file']);
  });

  describe('auth', () => {
    it('bắt buộc JWT_ACCESS_SECRET tối thiểu 32 byte và không in giá trị khi lỗi', () => {
      expect(captureError(baseEnv({ JWT_ACCESS_SECRET: undefined })).problems.join()).toMatch(/JWT_ACCESS_SECRET/);

      const error = captureError(baseEnv({ JWT_ACCESS_SECRET: 'short-secret-value' }));
      expect(error.problems).toEqual(['JWT_ACCESS_SECRET: tối thiểu 32 byte']);
      expect(error.message).not.toContain('short-secret-value');
    });

    it('production từ chối secret còn là placeholder', () => {
      const error = captureError(
        baseEnv({
          NODE_ENV: 'production',
          CORS_ORIGINS: 'https://app.example.test',
          JWT_ACCESS_SECRET: 'CHANGE_ME_WITH_AT_LEAST_32_RANDOM_BYTES',
        }),
      );
      expect(error.problems).toEqual(['JWT_ACCESS_SECRET: vẫn là giá trị mẫu, cần secret ngẫu nhiên']);
    });

    it('đọc thời hạn token và các tùy chọn', () => {
      const config = parseEnv(
        baseEnv({
          JWT_ACCESS_TTL: '10m',
          JWT_ISSUER: 'issuer-x',
          JWT_AUDIENCE: 'audience-y',
          REFRESH_TOKEN_TTL_DAYS: '7',
          EMAIL_VERIFICATION_TTL_MINUTES: '60',
          PASSWORD_RESET_TTL_MINUTES: '15',
          AUTH_COOKIE_NAME: 'rt',
          TRUST_PROXY: 'true',
        }),
      );
      expect(config.auth.jwt).toMatchObject({ ttlSeconds: 600, issuer: 'issuer-x', audience: 'audience-y' });
      expect(config.auth).toMatchObject({
        refreshTokenTtlDays: 7,
        emailVerificationTtlMinutes: 60,
        passwordResetTtlMinutes: 15,
        cookieName: 'rt',
      });
      expect(config.trustProxy).toBe(true);
    });

    it('từ chối thời hạn access token sai định dạng hoặc ngoài khoảng 1 phút – 1 giờ', () => {
      expect(captureError(baseEnv({ JWT_ACCESS_TTL: '15 minutes' })).problems[0]).toMatch(/^JWT_ACCESS_TTL/);
      expect(captureError(baseEnv({ JWT_ACCESS_TTL: '2h' })).problems[0]).toMatch(/^JWT_ACCESS_TTL/);
      expect(captureError(baseEnv({ JWT_ACCESS_TTL: '30s' })).problems[0]).toMatch(/^JWT_ACCESS_TTL/);
    });

    it('từ chối tên cookie không hợp lệ', () => {
      expect(captureError(baseEnv({ AUTH_COOKIE_NAME: 'bad name;' })).problems[0]).toMatch(/^AUTH_COOKIE_NAME/);
    });
  });
});
