import { createHmac, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { MEDIA_KEY_PATTERN, MediaStorage } from './media-storage.js';

/** Đường dẫn công khai của route phục vụ ảnh local (xem MediaController). */
export const LOCAL_MEDIA_ROUTE = '/api/v1/media/local';

/**
 * Lưu ảnh trên đĩa, chỉ dùng cho development (cấm ở production). URL ký bằng HMAC giống Storage thật:
 * /api/v1/media/local/<base64url(key)>.<exp>.<sig>
 */
export class LocalMediaStorage extends MediaStorage {
  private readonly signingKey: Buffer;

  constructor(
    private readonly rootDir: string,
    secret: string,
    private readonly now: () => Date = () => new Date(),
  ) {
    super();
    this.signingKey = createHmac('sha256', secret)
      .update('local-media-url:v1')
      .digest();
  }

  async put(key: string, body: Buffer): Promise<void> {
    const path = this.pathOf(key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, body, { flag: 'wx' });
  }

  async signedUrl(key: string, ttlSeconds: number): Promise<string> {
    this.pathOf(key);
    const exp = Math.floor(this.now().getTime() / 1000) + ttlSeconds;
    const encoded = Buffer.from(key).toString('base64url');
    return `${LOCAL_MEDIA_ROUTE}/${encoded}.${exp}.${this.sign(encoded, exp)}`;
  }

  async remove(keys: string[]): Promise<void> {
    await Promise.all(keys.map((key) => rm(this.pathOf(key), { force: true })));
  }

  /** Đọc tệp theo token đã ký; null nếu token sai, hết hạn hoặc tệp không tồn tại. */
  async readSigned(token: string): Promise<Buffer | null> {
    const [encoded, expText, signature] = token.split('.');
    if (!encoded || !expText || !signature || !/^\d{1,12}$/.test(expText))
      return null;
    const exp = Number(expText);
    if (exp * 1000 <= this.now().getTime()) return null;
    const expected = Buffer.from(this.sign(encoded, exp));
    const actual = Buffer.from(signature);
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual))
      return null;
    const key = Buffer.from(encoded, 'base64url').toString();
    if (!MEDIA_KEY_PATTERN.test(key)) return null;
    try {
      return await readFile(this.pathOf(key));
    } catch {
      return null;
    }
  }

  private sign(encodedKey: string, exp: number): string {
    return createHmac('sha256', this.signingKey)
      .update(`${encodedKey}.${exp}`)
      .digest('base64url');
  }

  /**
   * Đường dẫn tệp của một key: key phải đúng mẫu do server sinh, và đường dẫn đã chuẩn hóa phải nằm trong rootDir
   * (hai lớp chặn path traversal độc lập).
   */
  private pathOf(key: string): string {
    if (!MEDIA_KEY_PATTERN.test(key)) throw new Error('Invalid media key');
    const root = resolve(this.rootDir);
    const path = resolve(root, ...key.split('/'));
    if (!path.startsWith(root + sep)) throw new Error('Invalid media key');
    return path;
  }
}
