import { existsSync } from 'node:fs';
import { z } from 'zod';
import { envFileCandidates, resolveFromAppRoot } from './app-paths.js';
import { findDatabaseUrlProblem } from './database-url.js';

const DEFAULT_DEV_CORS_ORIGINS = ['http://localhost:3000', 'http://localhost:5173'];
const MIN_JWT_SECRET_BYTES = 32;
const PLACEHOLDER_MARKER = 'CHANGE_ME';

/**
 * Giới hạn tần suất cho các endpoint xác thực, tính theo IP và theo từng endpoint.
 * Hằng số ở đây (không qua biến môi trường); test có thể ghi đè qua AppConfig.
 */
const DEFAULT_AUTH_RATE_LIMITS = {
  /** register, login, verify-email, resend-verification, forgot-password, reset-password */
  credentials: { ttlMs: 60_000, limit: 10 },
  refresh: { ttlMs: 60_000, limit: 30 },
  /** Form công khai không cần đăng nhập (yêu cầu tư vấn, đặt lịch xem, nhận bảng giá). */
  publicForm: { ttlMs: 600_000, limit: 5 },
};

/**
 * OTP (SMS và email) và khóa đăng nhập. Hằng số (không qua biến môi trường) để mọi môi trường cùng chính sách;
 * test có thể ghi đè qua AppConfig.
 */
const DEFAULT_PHONE_AUTH = {
  otp: {
    ttlMinutes: 5,
    /** Khoảng cách tối thiểu giữa hai lần gửi mã tới cùng một số. */
    resendCooldownSeconds: 60,
    /** Số mã tối đa gửi tới một số điện thoại / một email trong 1 giờ. */
    maxPerHour: 5,
    /** Số mã tối đa cho một tài khoản trong 1 giờ (mọi kênh, mọi mục đích). */
    maxPerUserPerHour: 10,
    /** Số mã tối đa yêu cầu từ một IP trong 1 giờ (chống spam và tốn phí gửi). */
    maxPerIpPerHour: 30,
    /** Nhập sai quá số lần này thì mã bị vô hiệu. */
    maxAttempts: 5,
    /**
     * Gửi email mã LOGIN / RESET_PASSWORD ở nền, trả lời ngay: thời gian phản hồi và lỗi nhà cung cấp / hết hạn mức
     * không khác nhau giữa email có và không có tài khoản (chống dò tài khoản). Test đặt `false` để chạy tuần tự.
     */
    backgroundEmailForAnonymous: true,
  },
  /**
   * Khóa mật khẩu sau nhiều lần sai. `failureFloorMs`: mọi lần đăng nhập thất bại trả lời sau ít nhất chừng này
   * mili giây, để thời gian không lộ email / số có tài khoản (sai mật khẩu phải ghi bộ đếm vào database).
   */
  lockout: { maxFailedLogins: 5, lockMinutes: 15, failureFloorMs: 600 },
  /** Phiên khi không chọn "Ghi nhớ đăng nhập": cookie hết khi đóng trình duyệt, session tối đa 1 ngày. */
  shortSessionHours: 24,
};

export type SmsProvider = 'log' | 'none';
/** `resend`: gửi thật qua Resend; `log`: ghi mã ra log (chỉ development/test); `none`: tắt gửi (fail closed). */
export type EmailProvider = 'resend' | 'log' | 'none';

/** Mặc định nằm dưới hạn mức gói miễn phí của Resend (100 email/ngày, 3.000 email/tháng), chừa biên an toàn. */
const DEFAULT_EMAIL_DAILY_LIMIT = 90;
const DEFAULT_EMAIL_MONTHLY_LIMIT = 2900;
const DEFAULT_EMAIL_FROM_NAME = 'Asteria Property';
/** Khóa API Resend có dạng re_xxx; chỉ kiểm tra tiền tố, không bao giờ in giá trị. */
const RESEND_KEY_PATTERN = /^re_[A-Za-z0-9_]{8,200}$/;
export type MediaStorageDriver = 'supabase' | 'local' | 'none';
export type GeocodingProvider = 'nominatim' | 'none';

/** Ảnh tin đăng: hằng số chính sách (không qua biến môi trường). */
const DEFAULT_MEDIA_LIMITS = {
  maxUploadBytes: 10 * 1024 * 1024,
  /** Ảnh trong kho của một tin (gồm ảnh chưa dùng); chặn lạm dụng dung lượng. */
  maxPerListing: 60,
  minWidth: 600,
  minHeight: 400,
  /** URL ký có hiệu lực 1 giờ. */
  signedUrlTtlSeconds: 3600,
};
const DEFAULT_GEOCODING_USER_AGENT = 'real-estate-platform/1.0 (listing geocoder)';
const DEFAULT_NOMINATIM_URL = 'https://nominatim.openstreetmap.org';
const DEFAULT_LOCAL_MEDIA_DIR = '.media';
const DEFAULT_MEDIA_BUCKET = 'listing-media';

export interface RateLimit {
  ttlMs: number;
  limit: number;
}

export interface AppConfig {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  database: {
    /** Kết nối runtime của NestJS. */
    url: string;
    /** Đường dẫn tuyệt đối tới file CA (PEM) để xác minh chứng chỉ SSL của Supabase. */
    sslCaPath?: string;
  };
  /** Bật `trust proxy` của Express khi API chạy sau proxy (load balancer của Render, Nginx), để lấy đúng IP client. */
  trustProxy: boolean;
  /**
   * Bí mật dùng chung với proxy phía trước (middleware của apps/web trên Vercel). Request mang đúng bí mật này mới được
   * dùng IP khách do proxy chuyển kèm (header x-asteria-client-ip); không có thì IP lấy theo `trust proxy` như cũ.
   */
  proxySharedSecret?: string;
  /**
   * Chế độ Business Demo (DEMO_MODE=true): đăng ký bằng mật khẩu, dùng được ngay không cần OTP; xác minh email / CCCD
   * chỉ là quy trình minh họa, bắt buộc hoàn thành trước khi đăng tin. Không bao giờ đánh dấu email / số / danh tính
   * là đã xác minh thật. Tắt (mặc định): các endpoint minh họa trả 404 và áp dụng xác thực thật.
   */
  demoMode: boolean;
  cors: { origins: string[] };
  swagger: { enabled: boolean };
  auth: {
    jwt: { secret: string; ttlSeconds: number; issuer: string; audience: string };
    refreshTokenTtlDays: number;
    emailVerificationTtlMinutes: number;
    passwordResetTtlMinutes: number;
    cookieName: string;
    rateLimits: { credentials: RateLimit; refresh: RateLimit; publicForm: RateLimit };
    otp: {
      ttlMinutes: number;
      resendCooldownSeconds: number;
      maxPerHour: number;
      maxPerUserPerHour: number;
      maxPerIpPerHour: number;
      maxAttempts: number;
      backgroundEmailForAnonymous: boolean;
    };
    lockout: { maxFailedLogins: number; lockMinutes: number; failureFloorMs: number };
    shortSessionHours: number;
  };
  /**
   * Gửi SMS: `log` chỉ ghi mã OTP ra log của server (development/test, cấm ở production);
   * `none` = chưa có nhà cung cấp, mọi yêu cầu gửi mã bị từ chối (fail closed).
   */
  sms: { provider: SmsProvider };
  /**
   * Gửi email (OTP, thông báo bảo mật). Khóa API chỉ nằm ở đây, không bao giờ ghi log.
   * `dailyLimit` / `monthlyLimit`: số email tối đa server tự cho phép gửi, để không vượt gói miễn phí.
   */
  email: {
    provider: EmailProvider;
    resend?: { apiKey: string };
    from: { address: string; name: string };
    /** Địa chỉ hỗ trợ hiển thị trong email (không bắt buộc). */
    supportAddress?: string;
    dailyLimit: number;
    monthlyLimit: number;
  };
  /**
   * Lưu ảnh tin đăng. `supabase`: bucket riêng tư của Supabase Storage, đọc qua URL ký;
   * `local`: thư mục trên máy (chỉ development); `none`: tắt tải ảnh (fail closed).
   */
  media: {
    driver: MediaStorageDriver;
    supabase?: { url: string; serviceKey: string; bucket: string };
    /** Đường dẫn tuyệt đối của thư mục lưu ảnh khi driver = local. */
    localDir: string;
    maxUploadBytes: number;
    maxPerListing: number;
    minWidth: number;
    minHeight: number;
    signedUrlTtlSeconds: number;
  };
  /** Tìm địa chỉ qua OpenStreetMap Nominatim (proxy phía server, tối đa 1 request/giây, có cache). */
  geocoding: { provider: GeocodingProvider; baseUrl: string; userAgent: string };
}

const DURATION_UNITS_IN_SECONDS = { s: 1, m: 60, h: 3600 } as const;

/** "15m" → 900. Chỉ nhận số nguyên dương kèm đơn vị s, m hoặc h. */
export function parseDurationSeconds(value: string): number | null {
  const match = /^(\d+)([smh])$/.exec(value);
  if (!match) return null;
  return Number(match[1]) * DURATION_UNITS_IN_SECONDS[match[2] as keyof typeof DURATION_UNITS_IN_SECONDS];
}

/** Biến tùy chọn: chuỗi rỗng (ví dụ KEY="" chép từ .env.example) được coi như không đặt. */
const optionalText = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (typeof value === 'string' && value.trim() === '' ? undefined : value), schema.optional());

const booleanFlag = z.enum(['true', 'false']).transform((value) => value === 'true');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  // Render (và đa số PaaS) cấp cổng qua PORT; API_PORT đặt rõ thì được ưu tiên.
  API_PORT: z.coerce.number().int().min(1).max(65535).optional(),
  PORT: optionalText(z.coerce.number().int().min(1).max(65535)),
  DATABASE_URL: z.string({ error: 'bắt buộc' }).min(1, 'bắt buộc'),
  // Runtime không cần DIRECT_URL (dành cho Prisma CLI); nếu có thì vẫn phải hợp lệ.
  DIRECT_URL: z.string().min(1).optional(),
  DATABASE_SSL_CA_PATH: z.string().min(1).optional(),
  CORS_ORIGINS: z.string().optional(),
  SWAGGER_ENABLED: booleanFlag.optional(),
  TRUST_PROXY: booleanFlag.default(false),
  PROXY_SHARED_SECRET: optionalText(z.string()),
  DEMO_MODE: booleanFlag.default(false),
  JWT_ACCESS_SECRET: z.string({ error: 'bắt buộc' }).min(1, 'bắt buộc'),
  JWT_ACCESS_TTL: z
    .string()
    .default('15m')
    .transform((value, context) => {
      const seconds = parseDurationSeconds(value);
      if (seconds === null || seconds < 60 || seconds > 3600) {
        context.addIssue({ code: 'custom', message: 'phải có dạng như 15m, trong khoảng 1m đến 1h' });
        return z.NEVER;
      }
      return seconds;
    }),
  JWT_ISSUER: z.string().min(1).max(100).default('real-estate-api'),
  JWT_AUDIENCE: z.string().min(1).max(100).default('real-estate-platform'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  EMAIL_VERIFICATION_TTL_MINUTES: z.coerce.number().int().min(5).max(1440).default(30),
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().min(5).max(1440).default(30),
  AUTH_COOKIE_NAME: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,64}$/, 'chỉ gồm chữ, số, "_" hoặc "-" (tối đa 64 ký tự)')
    .default('real_estate_refresh'),
  SMS_PROVIDER: z.enum(['log', 'none']).optional(),
  EMAIL_PROVIDER: z.enum(['resend', 'log', 'none']).optional(),
  RESEND_API_KEY: optionalText(z.string().min(1)),
  EMAIL_FROM: optionalText(z.string().trim().max(254).pipe(z.email())),
  EMAIL_FROM_NAME: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^[^<>"\r\n]+$/, 'không chứa ký tự < > " hoặc xuống dòng')
    .default(DEFAULT_EMAIL_FROM_NAME),
  EMAIL_SUPPORT_ADDRESS: optionalText(z.string().trim().max(254).pipe(z.email())),
  EMAIL_DAILY_LIMIT: z.coerce.number().int().min(1).max(1_000_000).default(DEFAULT_EMAIL_DAILY_LIMIT),
  EMAIL_MONTHLY_LIMIT: z.coerce.number().int().min(1).max(10_000_000).default(DEFAULT_EMAIL_MONTHLY_LIMIT),
  MEDIA_STORAGE: z.enum(['supabase', 'local', 'none']).optional(),
  MEDIA_LOCAL_DIR: z.string().min(1).optional(),
  SUPABASE_URL: z.url({ protocol: /^https?$/ }).optional(),
  SUPABASE_SECRET_KEY: z.string().min(1).optional(),
  SUPABASE_STORAGE_BUCKET: z
    .string()
    .regex(/^[a-z0-9][a-z0-9_-]{1,62}$/, 'chỉ chữ thường, số, "-", "_"')
    .default(DEFAULT_MEDIA_BUCKET),
  GEOCODING_PROVIDER: z.enum(['nominatim', 'none']).optional(),
  NOMINATIM_URL: z.url({ protocol: /^https?$/ }).default(DEFAULT_NOMINATIM_URL),
  GEOCODING_USER_AGENT: z.string().min(10).max(200).default(DEFAULT_GEOCODING_USER_AGENT),
});

type RawEnv = z.infer<typeof envSchema>;

function parseOrigins(value: string): string[] {
  return value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function isHttpOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.origin === origin;
  } catch {
    return false;
  }
}

/** Các ràng buộc phụ thuộc nhiều biến. Trả về danh sách lỗi dạng "KEY: mô tả". */
function findCrossFieldProblems(env: RawEnv): string[] {
  const problems: string[] = [];
  const isProduction = env.NODE_ENV === 'production';
  const rules = { allowInsecureLocalhost: !isProduction };

  const databaseUrlProblem = findDatabaseUrlProblem(env.DATABASE_URL, rules);
  if (databaseUrlProblem) problems.push(`DATABASE_URL: ${databaseUrlProblem}`);

  if (env.DIRECT_URL) {
    const directUrlProblem = findDatabaseUrlProblem(env.DIRECT_URL, rules);
    if (directUrlProblem) problems.push(`DIRECT_URL: ${directUrlProblem}`);
  }

  if (env.DATABASE_SSL_CA_PATH && !existsSync(resolveFromAppRoot(env.DATABASE_SSL_CA_PATH))) {
    problems.push('DATABASE_SSL_CA_PATH: không tìm thấy file');
  }

  // Không bao giờ đưa secret vào thông báo lỗi.
  if (env.PROXY_SHARED_SECRET !== undefined) {
    if (Buffer.byteLength(env.PROXY_SHARED_SECRET, 'utf8') < MIN_JWT_SECRET_BYTES) {
      problems.push(`PROXY_SHARED_SECRET: tối thiểu ${MIN_JWT_SECRET_BYTES} byte`);
    } else if (isProduction && env.PROXY_SHARED_SECRET.includes(PLACEHOLDER_MARKER)) {
      problems.push('PROXY_SHARED_SECRET: đang là giá trị mẫu, cần tạo khóa ngẫu nhiên');
    }
  }

  if (Buffer.byteLength(env.JWT_ACCESS_SECRET, 'utf8') < MIN_JWT_SECRET_BYTES) {
    problems.push(`JWT_ACCESS_SECRET: tối thiểu ${MIN_JWT_SECRET_BYTES} byte`);
  } else if (isProduction && env.JWT_ACCESS_SECRET.includes(PLACEHOLDER_MARKER)) {
    problems.push('JWT_ACCESS_SECRET: vẫn là giá trị mẫu, cần secret ngẫu nhiên');
  }

  // Swagger công khai toàn bộ danh sách endpoint và schema: không bao giờ bật trên production
  // (dùng môi trường staging nếu cần tài liệu API trên server).
  if (isProduction && env.SWAGGER_ENABLED === true) {
    problems.push('SWAGGER_ENABLED: không được bật ở production');
  }

  // Ghi mã OTP ra log là lộ mã đăng nhập: chỉ dùng khi phát triển.
  if (isProduction && env.SMS_PROVIDER === 'log') {
    problems.push('SMS_PROVIDER: không được dùng "log" ở production');
  }

  // Email: giống SMS, "log" ghi mã OTP ra log nên cấm ở production; "resend" cần khóa và địa chỉ gửi.
  if (isProduction && env.EMAIL_PROVIDER === 'log') {
    problems.push('EMAIL_PROVIDER: không được dùng "log" ở production');
  }
  if (env.EMAIL_PROVIDER === 'resend') {
    if (!env.RESEND_API_KEY) {
      problems.push('RESEND_API_KEY: bắt buộc khi EMAIL_PROVIDER=resend');
    } else if (!RESEND_KEY_PATTERN.test(env.RESEND_API_KEY)) {
      problems.push('RESEND_API_KEY: sai định dạng (khóa Resend bắt đầu bằng "re_")');
    } else if (env.RESEND_API_KEY.includes(PLACEHOLDER_MARKER)) {
      problems.push('RESEND_API_KEY: vẫn là giá trị mẫu');
    }
    if (!env.EMAIL_FROM) problems.push('EMAIL_FROM: bắt buộc khi EMAIL_PROVIDER=resend');
    // Địa chỉ thử nghiệm của Resend chỉ gửi được tới chính chủ tài khoản Resend: không dùng cho người dùng thật.
    if (isProduction && env.EMAIL_FROM?.toLowerCase().endsWith('@resend.dev')) {
      problems.push('EMAIL_FROM: production cần domain đã xác minh trên Resend, không dùng @resend.dev');
    }
  }
  if (env.EMAIL_DAILY_LIMIT > env.EMAIL_MONTHLY_LIMIT) {
    problems.push('EMAIL_DAILY_LIMIT: không được lớn hơn EMAIL_MONTHLY_LIMIT');
  }

  if (isProduction && env.MEDIA_STORAGE === 'local') {
    problems.push('MEDIA_STORAGE: không được dùng "local" ở production');
  }
  if (env.MEDIA_STORAGE === 'supabase') {
    if (!env.SUPABASE_URL) problems.push('SUPABASE_URL: bắt buộc khi MEDIA_STORAGE=supabase');
    if (!env.SUPABASE_SECRET_KEY) problems.push('SUPABASE_SECRET_KEY: bắt buộc khi MEDIA_STORAGE=supabase');
  }

  if (isProduction && !env.CORS_ORIGINS) {
    problems.push('CORS_ORIGINS: bắt buộc ở production');
  }
  const invalidOrigins = parseOrigins(env.CORS_ORIGINS ?? '').filter((origin) => !isHttpOrigin(origin));
  if (invalidOrigins.length > 0) {
    problems.push(`CORS_ORIGINS: mỗi giá trị phải là origin http(s) không có đường dẫn, ví dụ https://example.com`);
  }
  return problems;
}

export class EnvValidationError extends Error {
  constructor(readonly problems: string[]) {
    super(`Biến môi trường không hợp lệ:\n${problems.map((problem) => `- ${problem}`).join('\n')}`);
    this.name = 'EnvValidationError';
  }
}

/**
 * Đọc và kiểm tra biến môi trường. Thông báo lỗi chỉ nêu tên biến và lý do,
 * không bao giờ chứa giá trị (connection string có mật khẩu).
 */
export function parseEnv(source: Record<string, string | undefined>): AppConfig {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new EnvValidationError(result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`));
  }

  const env = result.data;
  const problems = findCrossFieldProblems(env);
  if (problems.length > 0) throw new EnvValidationError(problems);

  return {
    nodeEnv: env.NODE_ENV,
    port: env.API_PORT ?? env.PORT ?? 4000,
    trustProxy: env.TRUST_PROXY,
    ...(env.PROXY_SHARED_SECRET ? { proxySharedSecret: env.PROXY_SHARED_SECRET } : {}),
    demoMode: env.DEMO_MODE,
    database: {
      url: env.DATABASE_URL,
      sslCaPath: env.DATABASE_SSL_CA_PATH ? resolveFromAppRoot(env.DATABASE_SSL_CA_PATH) : undefined,
    },
    cors: { origins: env.CORS_ORIGINS ? parseOrigins(env.CORS_ORIGINS) : DEFAULT_DEV_CORS_ORIGINS },
    swagger: { enabled: env.SWAGGER_ENABLED ?? env.NODE_ENV !== 'production' },
    auth: {
      jwt: {
        secret: env.JWT_ACCESS_SECRET,
        ttlSeconds: env.JWT_ACCESS_TTL,
        issuer: env.JWT_ISSUER,
        audience: env.JWT_AUDIENCE,
      },
      refreshTokenTtlDays: env.REFRESH_TOKEN_TTL_DAYS,
      emailVerificationTtlMinutes: env.EMAIL_VERIFICATION_TTL_MINUTES,
      passwordResetTtlMinutes: env.PASSWORD_RESET_TTL_MINUTES,
      cookieName: env.AUTH_COOKIE_NAME,
      rateLimits: DEFAULT_AUTH_RATE_LIMITS,
      ...DEFAULT_PHONE_AUTH,
    },
    sms: { provider: env.SMS_PROVIDER ?? (env.NODE_ENV === 'production' ? 'none' : 'log') },
    email: {
      provider: env.EMAIL_PROVIDER ?? (env.NODE_ENV === 'production' ? 'none' : 'log'),
      ...(env.EMAIL_PROVIDER === 'resend' && env.RESEND_API_KEY ? { resend: { apiKey: env.RESEND_API_KEY } } : {}),
      from: { address: env.EMAIL_FROM ?? 'no-reply@localhost', name: env.EMAIL_FROM_NAME },
      ...(env.EMAIL_SUPPORT_ADDRESS ? { supportAddress: env.EMAIL_SUPPORT_ADDRESS } : {}),
      dailyLimit: env.EMAIL_DAILY_LIMIT,
      monthlyLimit: env.EMAIL_MONTHLY_LIMIT,
    },
    media: {
      // Không tự chọn kho lưu: phải khai báo MEDIA_STORAGE (supabase | local); thiếu thì upload báo 503.
      driver: env.MEDIA_STORAGE ?? 'none',
      ...(env.MEDIA_STORAGE === 'supabase' && env.SUPABASE_URL && env.SUPABASE_SECRET_KEY
        ? {
            supabase: {
              url: env.SUPABASE_URL.replace(/\/+$/, ''),
              serviceKey: env.SUPABASE_SECRET_KEY,
              bucket: env.SUPABASE_STORAGE_BUCKET,
            },
          }
        : {}),
      localDir: resolveFromAppRoot(env.MEDIA_LOCAL_DIR ?? DEFAULT_LOCAL_MEDIA_DIR),
      ...DEFAULT_MEDIA_LIMITS,
    },
    geocoding: {
      provider: env.GEOCODING_PROVIDER ?? (env.NODE_ENV === 'test' ? 'none' : 'nominatim'),
      baseUrl: env.NOMINATIM_URL.replace(/\/+$/, ''),
      userAgent: env.GEOCODING_USER_AGENT,
    },
  };
}

/**
 * Nạp file .env khi chạy local (apps/api/.env được ưu tiên, sau đó .env ở gốc monorepo),
 * bất kể lệnh được chạy từ thư mục nào. Biến đã có trong môi trường (ví dụ trên VPS) không bị ghi đè.
 */
export function loadEnvFiles(): void {
  for (const candidate of envFileCandidates()) {
    if (existsSync(candidate)) process.loadEnvFile(candidate);
  }
}
