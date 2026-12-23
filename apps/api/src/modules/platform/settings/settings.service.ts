import { Inject, Injectable, Logger } from '@nestjs/common';
import { Clock } from '../../identity/index.js';
import { PlatformError } from '../shared/platform-error.js';
import { AppSettings, SettingsStore } from './app-settings.js';
import { isSettingKey, SETTING_DEFINITIONS, type SettingKey, type SettingValue } from './setting-definitions.js';

export interface SettingView {
  key: SettingKey;
  label: string;
  group: string;
  public: boolean;
  value: unknown;
  defaultValue: unknown;
  isDefault: boolean;
  updatedAt: string | null;
  updatedBy: { id: string; displayName: string | null } | null;
}

const CACHE_MS = 30_000;

@Injectable()
export class SettingsService extends AppSettings {
  private readonly logger = new Logger('Settings');
  private cache: { at: number; values: Map<string, unknown> } | null = null;

  constructor(
    @Inject(SettingsStore) private readonly store: SettingsStore,
    @Inject(Clock) private readonly clock: Clock,
  ) {
    super();
  }

  /** Giá trị hiện hành; giá trị lưu sai kiểu (sửa tay trong DB) bị bỏ qua, dùng mặc định. */
  async get<K extends SettingKey>(key: K): Promise<SettingValue<K>> {
    const stored = (await this.values()).get(key);
    const definition = SETTING_DEFINITIONS[key];
    if (stored === undefined) return definition.defaultValue;
    const parsed = definition.schema.safeParse(stored);
    if (!parsed.success) {
      this.logger.warn(`Giá trị cài đặt ${key} không hợp lệ, dùng mặc định`);
      return definition.defaultValue;
    }
    return parsed.data as SettingValue<K>;
  }

  async list(): Promise<SettingView[]> {
    const stored = new Map((await this.store.all()).map((row) => [row.key, row]));
    return (Object.keys(SETTING_DEFINITIONS) as SettingKey[]).map((key) => {
      const definition = SETTING_DEFINITIONS[key];
      const row = stored.get(key);
      const valid = row ? definition.schema.safeParse(row.value).success : false;
      return {
        key,
        label: definition.label,
        group: definition.group,
        public: definition.public,
        value: valid && row ? row.value : definition.defaultValue,
        defaultValue: definition.defaultValue,
        isDefault: !valid,
        updatedAt: row?.updatedAt.toISOString() ?? null,
        updatedBy: row?.updatedBy ?? null,
      };
    });
  }

  /** Thông tin công khai cho website (hotline, email, địa chỉ...). */
  async publicValues(): Promise<Record<string, unknown>> {
    const result: Record<string, unknown> = {};
    for (const key of Object.keys(SETTING_DEFINITIONS) as SettingKey[]) {
      if (SETTING_DEFINITIONS[key].public) result[key] = await this.get(key);
    }
    return result;
  }

  /** Ghi một cài đặt; `null` với khóa không nhận null nghĩa là về mặc định. Trả giá trị cũ để ghi audit. */
  async update(key: string, value: unknown, actorId: string): Promise<{ key: SettingKey; previous: unknown }> {
    if (!isSettingKey(key)) throw new PlatformError('SETTING_UNKNOWN');
    const previous = await this.get(key);
    const parsed = SETTING_DEFINITIONS[key].schema.safeParse(value);
    if (!parsed.success) throw new PlatformError('SETTING_INVALID', [key]);
    await this.store.put(key, parsed.data, actorId);
    this.cache = null;
    return { key, previous };
  }

  async reset(key: string): Promise<SettingKey> {
    if (!isSettingKey(key)) throw new PlatformError('SETTING_UNKNOWN');
    await this.store.reset(key);
    this.cache = null;
    return key;
  }

  private async values(): Promise<Map<string, unknown>> {
    const now = this.clock.now().getTime();
    if (!this.cache || now - this.cache.at > CACHE_MS) {
      this.cache = { at: now, values: new Map((await this.store.all()).map((row) => [row.key, row.value])) };
    }
    return this.cache.values;
  }
}
