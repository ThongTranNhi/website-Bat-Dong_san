import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMediaStorage } from './local-media-storage.js';
import { mediaKeys } from './media-storage.js';
import { SupabaseMediaStorage } from './supabase-media-storage.js';

const KEYS = mediaKeys(
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
);

describe('LocalMediaStorage', () => {
  let dir: string;
  let now: Date;
  let storage: LocalMediaStorage;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'media-'));
    now = new Date('2026-12-16T00:00:00Z');
    storage = new LocalMediaStorage(dir, 'unit-test-secret-with-32-bytes-or-more', () => now);
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it('chặn path traversal: key sai mẫu bị từ chối ở mọi thao tác, kể cả token đã ký', async () => {
    const evil = ['../../etc/passwd', 'listings/../../x.webp', '/etc/passwd', 'listings\\..\\x.webp', `${KEYS.storageKey}/../../x`];
    for (const key of evil) {
      await expect(storage.put(key, Buffer.from('x'))).rejects.toThrow('Invalid media key');
      await expect(storage.signedUrl(key, 60)).rejects.toThrow('Invalid media key');
      await expect(storage.remove([key])).rejects.toThrow('Invalid media key');
    }
    // Token có chữ ký hợp lệ nhưng key trỏ ra ngoài thư mục: vẫn không đọc.
    const forged = await storage.signedUrl(KEYS.storageKey, 60);
    const [, exp] = forged.split('/').at(-1)!.split('.');
    const encoded = Buffer.from('../../etc/passwd').toString('base64url');
    expect(await storage.readSigned(`${encoded}.${exp}.sig`)).toBeNull();
  });

  it('đọc lại tệp qua URL ký; token sai hoặc hết hạn bị từ chối', async () => {
    await storage.put(KEYS.storageKey, Buffer.from('webp-bytes'));
    const url = await storage.signedUrl(KEYS.storageKey, 60);
    const token = url.split('/').at(-1)!;
    expect((await storage.readSigned(token))?.toString()).toBe('webp-bytes');

    const tampered = token.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A'));
    expect(await storage.readSigned(tampered)).toBeNull();

    now = new Date(now.getTime() + 61_000);
    expect(await storage.readSigned(token)).toBeNull();
  });

  it('chỉ nhận key do server sinh (chặn path traversal); xóa bỏ qua tệp không tồn tại', async () => {
    await expect(storage.put('../../etc/passwd', Buffer.from('x'))).rejects.toThrow();
    await storage.put(KEYS.thumbKey, Buffer.from('t'));
    await storage.remove([KEYS.thumbKey, KEYS.storageKey]);
    const token = (await storage.signedUrl(KEYS.thumbKey, 60)).split('/').at(-1)!;
    expect(await storage.readSigned(token)).toBeNull();
  });
});

describe('SupabaseMediaStorage', () => {
  const options = { url: 'https://project.supabase.co', serviceKey: 'service-key', bucket: 'listing-media' };

  it('gọi REST API Storage với secret key ở header, trả URL ký tuyệt đối', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchFn = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      if (url.includes('/object/sign/'))
        return Response.json({ signedURL: `/object/sign/listing-media/${KEYS.storageKey}?token=abc` });
      return Response.json({});
    }) as unknown as typeof fetch;
    const storage = new SupabaseMediaStorage(options, fetchFn);

    await storage.put(KEYS.storageKey, Buffer.from('x'), 'image/webp');
    expect(calls[0].url).toBe(`https://project.supabase.co/storage/v1/object/listing-media/${KEYS.storageKey}`);
    expect(calls[0].init.headers).toMatchObject({
      authorization: 'Bearer service-key',
      'content-type': 'image/webp',
      'x-upsert': 'false',
    });

    expect(await storage.signedUrl(KEYS.storageKey, 3600)).toBe(
      `https://project.supabase.co/storage/v1/object/sign/listing-media/${KEYS.storageKey}?token=abc`,
    );
    expect(JSON.parse(calls[1].init.body as string)).toEqual({ expiresIn: 3600 });

    await storage.remove([KEYS.storageKey]);
    expect(calls[2].init.method).toBe('DELETE');
    expect(JSON.parse(calls[2].init.body as string)).toEqual({ prefixes: [KEYS.storageKey] });
  });

  it('lỗi từ Storage được báo MEDIA_STORAGE_UNAVAILABLE', async () => {
    const storage = new SupabaseMediaStorage(
      options,
      (async () => new Response('denied', { status: 403 })) as unknown as typeof fetch,
    );
    await expect(storage.put(KEYS.storageKey, Buffer.from('x'), 'image/webp')).rejects.toMatchObject({
      code: 'MEDIA_STORAGE_UNAVAILABLE',
    });
  });
});
