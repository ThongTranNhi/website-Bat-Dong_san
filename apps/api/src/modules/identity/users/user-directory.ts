import { Inject, Injectable } from '@nestjs/common';
import type { RoleCode } from '../roles/role-codes.js';
import { UsersRepository } from './users.repository.js';

/** Role nhân viên (được giao Lead, dẫn khách xem nhà). */
export const STAFF_ROLE_CODES: readonly RoleCode[] = ['EMPLOYEE', 'TEAM_LEAD', 'ADMIN', 'SUPER_ADMIN'];

export interface StaffMember {
  id: string;
  displayName: string;
  roles: RoleCode[];
}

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

  /** Id các tài khoản đang hoạt động có ít nhất một role trong danh sách (đọc theo trang 50). */
  async activeUserIds(roles: readonly RoleCode[]): Promise<string[]> {
    const ids = new Set<string>();
    for (const role of roles) {
      for (let page = 1; ; page += 1) {
        const { items, total } = await this.users.listForAdmin({ status: 'ACTIVE', role, page, pageSize: 50 });
        for (const user of items) ids.add(user.id);
        if (page * 50 >= total || items.length === 0) break;
      }
    }
    return [...ids];
  }

  /** Nhân viên đang hoạt động (để phân công Lead, lịch hẹn). */
  async activeStaff(): Promise<StaffMember[]> {
    const staff = new Map<string, StaffMember>();
    for (const role of STAFF_ROLE_CODES) {
      for (let page = 1; ; page += 1) {
        const { items, total } = await this.users.listForAdmin({ status: 'ACTIVE', role, page, pageSize: 50 });
        for (const user of items) staff.set(user.id, { id: user.id, displayName: user.displayName, roles: user.roles });
        if (page * 50 >= total || items.length === 0) break;
      }
    }
    return [...staff.values()].sort((a, b) => a.displayName.localeCompare(b.displayName, 'vi'));
  }
}
