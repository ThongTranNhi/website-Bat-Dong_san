import { buildPgPoolConfig, findDatabaseUrlProblem } from './database-url.js';

const STRICT = { allowInsecureLocalhost: false };
const DEV = { allowInsecureLocalhost: true };
const SECRET = 'S3cretPassw0rd'; // gitleaks:allow — mật khẩu giả cho test che chuỗi kết nối

describe('findDatabaseUrlProblem', () => {
  it('chấp nhận URL Supabase có sslmode=require', () => {
    expect(findDatabaseUrlProblem(`postgresql://prisma:${SECRET}@pooler.example.test:5432/postgres?sslmode=require`, STRICT)).toBeNull();
  });

  it('từ chối URL từ xa không bật SSL', () => {
    expect(findDatabaseUrlProblem(`postgresql://prisma:${SECRET}@db.example.test:5432/postgres`, DEV)).toMatch(/SSL/);
    expect(findDatabaseUrlProblem(`postgresql://prisma:${SECRET}@db.example.test:5432/postgres?sslmode=disable`, DEV)).toMatch(/SSL/);
  });

  it('cho phép localhost không SSL chỉ khi được phép (ngoài production)', () => {
    const localUrl = 'postgresql://realestate:change-me@localhost:5432/realestate';
    expect(findDatabaseUrlProblem(localUrl, DEV)).toBeNull();
    expect(findDatabaseUrlProblem(localUrl, STRICT)).toMatch(/SSL/);
  });

  it('từ chối giao thức khác, URL hỏng, thiếu username hoặc database', () => {
    expect(findDatabaseUrlProblem('mysql://u:p@h:3306/db?sslmode=require', STRICT)).toMatch(/postgresql/);
    expect(findDatabaseUrlProblem('not a url', STRICT)).toMatch(/URL hợp lệ/);
    expect(findDatabaseUrlProblem('postgresql://h.example.test:5432/db?sslmode=require', STRICT)).toMatch(/username/);
    expect(findDatabaseUrlProblem('postgresql://u:p@h.example.test:5432?sslmode=require', STRICT)).toMatch(/database/);
  });

  it('không bao giờ đưa mật khẩu vào thông báo lỗi', () => {
    const problem = findDatabaseUrlProblem(`postgresql://prisma:${SECRET}@db.example.test:5432/postgres`, STRICT);
    expect(problem).not.toContain(SECRET);
  });
});

describe('buildPgPoolConfig', () => {
  it('bỏ tham số SSL khỏi URL và bật xác minh chứng chỉ', () => {
    const config = buildPgPoolConfig('postgresql://u:p@db.example.test:5432/postgres?sslmode=require&pgbouncer=true');
    expect(config.connectionString).not.toContain('sslmode');
    expect(config.connectionString).toContain('pgbouncer=true');
    expect(config.ssl).toEqual({ rejectUnauthorized: true });
  });

  it('gắn CA khi được cung cấp', () => {
    const config = buildPgPoolConfig('postgresql://u:p@db.example.test:5432/postgres?sslmode=verify-full', 'PEM');
    expect(config.ssl).toEqual({ rejectUnauthorized: true, ca: 'PEM' });
  });

  it('tắt SSL cho localhost không khai báo sslmode', () => {
    expect(buildPgPoolConfig('postgresql://u:p@localhost:5432/db').ssl).toBe(false);
  });
});
