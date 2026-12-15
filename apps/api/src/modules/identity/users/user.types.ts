import type { RoleCode } from '../roles/role-codes.js';

export type UserStatus = 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED' | 'DISABLED';

/** Tài khoản kèm profile và role, dùng nội bộ trong Identity. Không trả trực tiếp ra API. */
export interface UserAccount {
  id: string;
  /** Không bắt buộc với tài khoản đăng ký bằng số điện thoại. */
  email: string | null;
  normalizedEmail: string | null;
  /** Số người dùng nhập; `normalizedPhone` là dạng E.164 dùng để tra cứu. */
  phone: string | null;
  normalizedPhone: string | null;
  passwordHash: string;
  status: UserStatus;
  emailVerifiedAt: Date | null;
  phoneVerifiedAt: Date | null;
  lastLoginAt: Date | null;
  /** Số lần sai mật khẩu liên tiếp và thời điểm hết khóa đăng nhập bằng mật khẩu. */
  failedLoginCount: number;
  lockedUntil: Date | null;
  displayName: string;
  deletionRequestedAt: Date | null;
  roles: RoleCode[];
  /** Mã permission gộp từ mọi role của user (bảng role_permissions). */
  permissions: string[];
}

/** Dữ liệu an toàn để trả cho chính người dùng (GET /auth/me, /me/profile). */
export interface CurrentUserView {
  id: string;
  email: string | null;
  /** Dạng hiển thị 0912 345 678. */
  phone: string | null;
  displayName: string;
  role: RoleCode;
  emailVerifiedAt: string | null;
  phoneVerifiedAt: string | null;
  deletionRequestedAt: string | null;
}
