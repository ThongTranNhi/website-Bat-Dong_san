import { Inject, Injectable } from '@nestjs/common';
import { UsersRepository } from './users.repository.js';

/** Thông tin tối thiểu về một user mà module khác (ví dụ kiểm duyệt) được phép xem. */
export interface UserSummary {
  id: string;
  displayName: string;
  email: string | null;
}

/**
 * API công khai của Identity cho các module khác tra cứu user, thay vì truy vấn trực tiếp bảng users.
 * Không trả hash mật khẩu, trạng thái hay role.
 */
@Injectable()
export class UserDirectory {
  constructor(
    @Inject(UsersRepository) private readonly users: UsersRepository,
  ) {}

  async getSummaries(
    userIds: readonly string[],
  ): Promise<Map<string, UserSummary>> {
    const summaries = new Map<string, UserSummary>();
    for (const id of new Set(userIds)) {
      const user = await this.users.findById(id);
      if (user)
        summaries.set(id, {
          id: user.id,
          displayName: user.displayName,
          email: user.email,
        });
    }
    return summaries;
  }
}
