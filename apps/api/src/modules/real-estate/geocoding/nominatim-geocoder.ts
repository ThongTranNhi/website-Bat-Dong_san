import { Logger } from '@nestjs/common';
import { RealEstateError } from '../shared/real-estate-error.js';
import { type GeocodeResult, Geocoder } from './geocoder.js';

/** Chính sách Nominatim: tối đa 1 request/giây, có User-Agent nhận diện, nên cache kết quả. */
const MIN_INTERVAL_MS = 1_100;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX_ENTRIES = 2_000;
/** Không xếp hàng quá nhiều: request chờ quá lâu bị từ chối thay vì treo. */
const MAX_QUEUE = 20;
const REQUEST_TIMEOUT_MS = 8_000;
const RESULT_LIMIT = 5;
/**
 * Khu vực ưu tiên (TP.HCM, nơi nền tảng hoạt động): lon trái, lat trên, lon phải, lat dưới. Không kèm
 * `bounded=1` nên vẫn tìm được nơi khác, chỉ xếp kết quả trong TP.HCM lên trước.
 */
const PREFERRED_VIEWBOX = '106.35,11.17,107.05,10.35';

interface NominatimPlace {
  display_name?: unknown;
  lat?: unknown;
  lon?: unknown;
}

interface NominatimOptions {
  baseUrl: string;
  userAgent: string;
}

/**
 * Proxy tới OpenStreetMap Nominatim, giới hạn trong Việt Nam, tiếng Việt. Mọi request đi qua một hàng
 * đợi tuần tự cách nhau ≥ 1,1 giây; kết quả được cache 24 giờ (LRU) theo câu truy vấn đã chuẩn hóa.
 */
export class NominatimGeocoder extends Geocoder {
  private readonly logger = new Logger(NominatimGeocoder.name);
  private readonly cache = new Map<string, { at: number; value: unknown }>();
  private tail: Promise<unknown> = Promise.resolve();
  private lastRequestAt = 0;
  private queued = 0;

  constructor(
    private readonly options: NominatimOptions,
    private readonly fetchFn: typeof fetch = fetch,
    private readonly now: () => number = Date.now,
    private readonly sleep: (ms: number) => Promise<void> = (ms) =>
      new Promise((resolve) => setTimeout(resolve, ms)),
  ) {
    super();
  }

  /**
   * Thử lần lượt các biến thể của câu truy vấn (xem `searchVariants`), dừng ở biến thể đầu tiên có kết quả.
   * Mỗi biến thể là một request riêng trong hàng đợi và được cache riêng.
   */
  async search(query: string): Promise<GeocodeResult[]> {
    for (const variant of searchVariants(query)) {
      const results = await this.searchOnce(variant);
      if (results.length > 0) return results;
    }
    return [];
  }

  private async searchOnce(normalized: string): Promise<GeocodeResult[]> {
    const params = new URLSearchParams({
      q: normalized,
      format: 'jsonv2',
      countrycodes: 'vn',
      'accept-language': 'vi',
      limit: String(RESULT_LIMIT),
      viewbox: PREFERRED_VIEWBOX,
    });
    const places = await this.cached(`search:${normalized}`, () =>
      this.fetchJson(`/search?${params.toString()}`),
    );
    return (Array.isArray(places) ? places : [])
      .map((place) => toResult(place as NominatimPlace))
      .filter((result): result is GeocodeResult => result !== null);
  }

  async reverse(lat: number, lng: number): Promise<GeocodeResult | null> {
    // Làm tròn ~11 m để tăng tỉ lệ trúng cache và không gửi tọa độ quá chính xác ra ngoài.
    const [rLat, rLng] = [lat.toFixed(4), lng.toFixed(4)];
    const params = new URLSearchParams({
      lat: rLat,
      lon: rLng,
      format: 'jsonv2',
      'accept-language': 'vi',
      zoom: '18',
    });
    const place = await this.cached(`reverse:${rLat},${rLng}`, () =>
      this.fetchJson(`/reverse?${params.toString()}`),
    );
    return place && typeof place === 'object'
      ? toResult(place as NominatimPlace)
      : null;
  }

  private async cached(key: string, load: () => Promise<unknown>) {
    const hit = this.cache.get(key);
    if (hit && this.now() - hit.at < CACHE_TTL_MS) {
      this.cache.delete(key);
      this.cache.set(key, hit);
      return hit.value;
    }
    const value = await this.enqueue(load);
    this.cache.set(key, { at: this.now(), value });
    while (this.cache.size > CACHE_MAX_ENTRIES) {
      const oldest = this.cache.keys().next().value;
      if (oldest === undefined) break;
      this.cache.delete(oldest);
    }
    return value;
  }

  /** Hàng đợi tuần tự: request sau chỉ bắt đầu khi request trước xong và đã đủ khoảng cách. */
  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    if (this.queued >= MAX_QUEUE)
      return Promise.reject(new RealEstateError('GEOCODING_UNAVAILABLE'));
    this.queued += 1;
    const run = this.tail.then(async () => {
      const wait = this.lastRequestAt + MIN_INTERVAL_MS - this.now();
      if (wait > 0) await this.sleep(wait);
      this.lastRequestAt = this.now();
      return task();
    });
    this.tail = run.catch(() => undefined);
    return run.finally(() => {
      this.queued -= 1;
    });
  }

  private async fetchJson(path: string): Promise<unknown> {
    let response: Response;
    try {
      response = await this.fetchFn(`${this.options.baseUrl}${path}`, {
        headers: {
          'user-agent': this.options.userAgent,
          accept: 'application/json',
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      this.logger.warn(
        `Geocoding request failed: ${error instanceof Error ? error.name : 'unknown'}`,
      );
      throw new RealEstateError('GEOCODING_UNAVAILABLE');
    }
    if (!response.ok) {
      this.logger.warn(`Geocoding responded ${response.status}`);
      throw new RealEstateError('GEOCODING_UNAVAILABLE');
    }
    return response.json();
  }
}

function toResult(place: NominatimPlace): GeocodeResult | null {
  const lat = Number(place.lat);
  const lng = Number(place.lon);
  if (
    typeof place.display_name !== 'string' ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng)
  )
    return null;
  return { label: place.display_name.slice(0, 300), lat, lng };
}

/**
 * Các câu truy vấn sẽ thử, theo thứ tự. Nominatim thường không tìm được địa chỉ Việt Nam gõ đầy đủ vì:
 * - dữ liệu OSM đặt dấu kiểu cũ ("Tuý") còn người dùng gõ kiểu mới ("Túy"), và ngược lại;
 * - số nhà/hẻm ("214/29A") hầu như không có trong OSM;
 * - OSM đã dùng tên đơn vị hành chính sau sáp nhập, không còn "Phường 12", "Quận Bình Thạnh".
 * Vì vậy sau câu gốc, thử bản bỏ số nhà, bỏ phường/quận đánh số, bỏ chữ "quận/huyện" và bỏ dấu.
 */
export function searchVariants(query: string): string[] {
  const normalized = query.trim().replace(/\s+/g, ' ').toLowerCase();
  const simplified = removeAccents(normalized)
    .replace(/,/g, ' ')
    // Số nhà / hẻm ở đầu: "214/29a", "số 12", "12a-14".
    .replace(/^\s*(so\s+)?\d+[a-z]?([/-]\d+[a-z]?)*\b/, ' ')
    .replace(/\b(hem|ngo|ngach|kiet)\s+\d+[a-z]?([/-]\d+[a-z]?)*\b/g, ' ')
    // Phường/quận đánh số không còn trong OSM; quận/huyện có tên thì giữ tên.
    .replace(/\b(phuong|p\.?|quan|q\.?)\s*\d+\b/g, ' ')
    .replace(/\b(quan|huyen|duong)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return [...new Set([normalized, simplified])].filter((variant) => variant.length > 0);
}

function removeAccents(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd');
}
