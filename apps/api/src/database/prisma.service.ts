import { readFileSync } from 'node:fs';
import { Inject, Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { APP_CONFIG } from '../config/app-config.token.js';
import { buildPgPoolConfig } from '../config/database-url.js';
import type { AppConfig } from '../config/env.js';
import { PrismaClient } from '../generated/prisma/client.js';

/**
 * Prisma Client dùng DATABASE_URL qua driver adapter `pg`.
 * Không gọi `$connect()` khi khởi động: kết nối được mở khi có truy vấn đầu tiên, để API vẫn
 * khởi động và trả `/health/live` khi database tạm thời không truy cập được.
 * Không chạy migration ở đây; migration chỉ chạy bằng Prisma CLI.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnApplicationShutdown {
  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    const { url, sslCaPath } = config.database;
    // sslCaPath đã được chuẩn hóa thành đường dẫn tuyệt đối khi kiểm tra biến môi trường.
    const caCertificate = sslCaPath ? readFileSync(sslCaPath, 'utf8') : undefined;
    super({ adapter: new PrismaPg(buildPgPoolConfig(url, caCertificate)) });
  }

  /**
   * Đóng kết nối ở bước cuối cùng khi tắt (sau `beforeApplicationShutdown`): việc nền còn dở, như ghi trạng thái mã OTP
   * sau khi gửi email (OtpService), vẫn dùng được database.
   */
  async onApplicationShutdown(): Promise<void> {
    await this.$disconnect();
  }
}
