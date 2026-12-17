import type { UserAccount } from './user.types.js';

export interface NewPendingMember {
  email: string;
  normalizedEmail: string;
  passwordHash: string;
  displayName: string;
  verificationToken: { tokenHash: string; expiresAt: Date };
}

/** Dữ liệu đăng ký bằng số điện thoại. Email (nếu có) chỉ là thông tin liên hệ, chưa xác minh. */
export interface PhoneMemberInput {
  phone: string;
  normalizedPhone: string;
  passwordHash: string;
  displayName: string;
  email: string | null;
  normalizedEmail: string | null;
}

export interface ProfileChanges {
  displayName?: string;
  /** `null` để xóa email. Đổi email thì email mới ở trạng thái chưa xác minh. */
  email?: { email: string; normalizedEmail: string } | null;
}

export type ProfileUpdateResult = 'UPDATED' | 'EMAIL_TAKEN';

/** Port lưu trữ user. Bản Prisma dùng ở runtime; test dùng bản in-memory. User đã xóa mềm bị bỏ qua. */
export abstract class UsersRepository {
  abstract findByNormalizedEmail(normalizedEmail: string): Promise<UserAccount | null>;
  abstract findByNormalizedPhone(normalizedPhone: string): Promise<UserAccount | null>;
  abstract findById(id: string): Promise<UserAccount | null>;
  /**
   * Tạo user PENDING_VERIFICATION + profile + role MEMBER + token xác minh trong một transaction.
   * Trả `null` nếu email (đã chuẩn hóa) đã tồn tại, kể cả khi hai request đăng ký chạy đồng thời.
   */
  abstract createPendingMember(input: NewPendingMember): Promise<UserAccount | null>;
  /**
   * Tạo user PENDING_VERIFICATION bằng số điện thoại + profile + role MEMBER. Nếu email đã thuộc tài khoản
   * khác thì bỏ qua email (không báo lỗi để không tiết lộ email đã đăng ký). Trả `null` nếu số đã tồn tại.
   */
  abstract createPendingPhoneMember(input: PhoneMemberInput): Promise<UserAccount | null>;
  /**
   * Ghi đè thông tin của tài khoản số điện thoại còn PENDING_VERIFICATION (người đăng ký lại trước khi xác minh).
   * Trả `false` nếu tài khoản không còn ở trạng thái chờ.
   */
  abstract replacePendingPhoneMember(userId: string, input: PhoneMemberInput): Promise<boolean>;
  /** Đánh dấu số điện thoại đã xác minh; tài khoản PENDING_VERIFICATION chuyển sang ACTIVE. */
  /**
   * Kích hoạt tài khoản chờ xác minh số điện thoại, chỉ khi mật khẩu vẫn là `expectedPasswordHash`
   * (một câu UPDATE có điều kiện). `false` nếu tài khoản không còn chờ xác minh hoặc mật khẩu đã bị đổi.
   */
  abstract activatePendingPhoneMember(userId: string, at: Date, expectedPasswordHash: string): Promise<boolean>;
  /** Đăng nhập thành công: ghi thời điểm và xóa bộ đếm sai mật khẩu / khóa. */
  abstract recordLogin(userId: string, at: Date): Promise<void>;
  /**
   * Tăng bộ đếm sai mật khẩu (nguyên tử). Đạt `maxFailures` thì khóa tới `lockUntil` và đặt bộ đếm về 0.
   * Trả `true` nếu lần này làm tài khoản bị khóa.
   */
  abstract recordFailedLogin(userId: string, maxFailures: number, lockUntil: Date): Promise<boolean>;
  /** Đặt mật khẩu mới và xóa khóa đăng nhập. */
  abstract updatePassword(userId: string, passwordHash: string): Promise<void>;
  abstract updateProfile(userId: string, changes: ProfileChanges): Promise<ProfileUpdateResult>;
  /** Đổi số điện thoại (đã xác minh bằng OTP). Trả `false` nếu số đã thuộc tài khoản khác. */
  abstract changePhone(userId: string, phone: string, normalizedPhone: string, at: Date): Promise<boolean>;
  abstract requestDeletion(userId: string, at: Date): Promise<void>;
}
