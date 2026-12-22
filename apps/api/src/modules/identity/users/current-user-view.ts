import { highestRole } from '../roles/role-codes.js';
import { formatPhoneForDisplay } from './normalize-phone.js';
import type { CurrentUserView, UserAccount } from './user.types.js';

/** Dữ liệu tài khoản trả cho chính chủ: không có hash mật khẩu, bộ đếm khóa hay permission. */
export function toCurrentUserView(user: UserAccount): CurrentUserView {
  return {
    id: user.id,
    email: user.email,
    phone: user.normalizedPhone ? formatPhoneForDisplay(user.normalizedPhone) : null,
    displayName: user.displayName,
    role: highestRole(user.roles),
    emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
    phoneVerifiedAt: user.phoneVerifiedAt?.toISOString() ?? null,
    deletionRequestedAt: user.deletionRequestedAt?.toISOString() ?? null,
    status: user.status,
    createdAt: user.createdAt.toISOString(),
    demoEmailVerifiedAt: user.demoEmailVerifiedAt?.toISOString() ?? null,
    demoIdentityVerifiedAt: user.demoIdentityVerifiedAt?.toISOString() ?? null,
  };
}
