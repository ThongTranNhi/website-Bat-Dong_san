import type { SettingKey, SettingValue } from './setting-definitions.js';

export interface StoredSetting {
  key: string;
  value: unknown;
  updatedAt: Date;
  updatedBy: { id: string; displayName: string | null } | null;
}

/** Kho cài đặt. Đọc có cache ngắn ở bản Prisma; ghi xóa cache. */
export abstract class SettingsStore {
  abstract all(): Promise<StoredSetting[]>;
  abstract put(key: SettingKey, value: unknown, actorId: string): Promise<void>;
  /** Xóa giá trị đã lưu (trở về mặc định). */
  abstract reset(key: SettingKey): Promise<void>;
}

export abstract class AppSettings {
  abstract get<K extends SettingKey>(key: K): Promise<SettingValue<K>>;
}
