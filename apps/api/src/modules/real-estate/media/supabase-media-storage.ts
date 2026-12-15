import { Logger } from '@nestjs/common';
import { RealEstateError } from '../shared/real-estate-error.js';
import { MediaStorage } from './media-storage.js';

const REQUEST_TIMEOUT_MS = 15_000;

interface SupabaseStorageOptions {
  url: string;
  serviceKey: string;
  bucket: string;
}

/**
 * Supabase Storage qua REST API, bucket riêng tư. Secret key chỉ dùng phía server và không bao giờ
 * được ghi log hay trả về client. Lỗi từ Storage được báo chung là MEDIA_STORAGE_UNAVAILABLE.
 */
export class SupabaseMediaStorage extends MediaStorage {
  private readonly logger = new Logger(SupabaseMediaStorage.name);

  constructor(
    private readonly options: SupabaseStorageOptions,
    private readonly fetchFn: typeof fetch = fetch,
  ) {
    super();
  }

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    await this.request(`object/${this.options.bucket}/${key}`, {
      method: 'POST',
      headers: {
        'content-type': contentType,
        'cache-control': 'max-age=31536000',
        'x-upsert': 'false',
      },
      body: new Uint8Array(body),
    });
  }

  async signedUrl(key: string, ttlSeconds: number): Promise<string> {
    const response = await this.request(
      `object/sign/${this.options.bucket}/${key}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ expiresIn: ttlSeconds }),
      },
    );
    const payload = (await response.json()) as { signedURL?: unknown };
    if (typeof payload.signedURL !== 'string')
      throw new RealEstateError('MEDIA_STORAGE_UNAVAILABLE');
    return `${this.options.url}/storage/v1${payload.signedURL}`;
  }

  async remove(keys: string[]): Promise<void> {
    if (keys.length === 0) return;
    await this.request(`object/${this.options.bucket}`, {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prefixes: keys }),
    });
  }

  private async request(
    path: string,
    init: Omit<RequestInit, 'headers'> & { headers: Record<string, string> },
  ): Promise<Response> {
    let response: Response;
    try {
      response = await this.fetchFn(
        `${this.options.url}/storage/v1/${path}`,
        {
          ...init,
          headers: {
            ...init.headers,
            authorization: `Bearer ${this.options.serviceKey}`,
            apikey: this.options.serviceKey,
          },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        },
      );
    } catch (error) {
      this.logger.warn(
        `Storage request failed: ${error instanceof Error ? error.name : 'unknown'}`,
      );
      throw new RealEstateError('MEDIA_STORAGE_UNAVAILABLE');
    }
    if (!response.ok) {
      // Chỉ ghi mã trạng thái; không ghi URL ký hay header.
      this.logger.warn(`Storage responded ${response.status}`);
      throw new RealEstateError('MEDIA_STORAGE_UNAVAILABLE');
    }
    return response;
  }
}
