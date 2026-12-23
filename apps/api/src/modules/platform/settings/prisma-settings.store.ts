import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import { SettingsStore, type StoredSetting } from './app-settings.js';
import type { SettingKey } from './setting-definitions.js';

@Injectable()
export class PrismaSettingsStore extends SettingsStore {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    super();
  }

  async all(): Promise<StoredSetting[]> {
    const rows = await this.prisma.appSetting.findMany({
      include: { updatedBy: { select: { id: true, profile: { select: { displayName: true } } } } },
    });
    return rows.map((row) => ({
      key: row.key,
      value: row.value,
      updatedAt: row.updatedAt,
      updatedBy: row.updatedBy ? { id: row.updatedBy.id, displayName: row.updatedBy.profile?.displayName ?? null } : null,
    }));
  }

  async put(key: SettingKey, value: unknown, actorId: string): Promise<void> {
    const json = value as Prisma.InputJsonValue;
    await this.prisma.appSetting.upsert({
      where: { key },
      create: { key, value: json, updatedById: actorId },
      update: { value: json, updatedById: actorId },
    });
  }

  async reset(key: SettingKey): Promise<void> {
    await this.prisma.appSetting.deleteMany({ where: { key } });
  }
}
