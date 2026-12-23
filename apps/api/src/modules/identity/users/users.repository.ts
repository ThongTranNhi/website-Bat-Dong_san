import type { RoleCode } from '../roles/role-codes.js';
import type { DemoVerificationStep, UserAccount, UserStatus } from './user.types.js';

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

/**
 * Đăng ký bằng email (kênh xác minh chính) kèm số điện thoại liên hệ; số chưa được xác minh.
 * `email = null`: email đang nằm (chưa xác minh) ở một tài khoản khác; tài khoản chờ chỉ nhận email khi người đăng ký
 * nhập đúng mã gửi tới email đó (`activatePendingEmailMember` với `claim`).
 */
export interface EmailMemberInput {
  email: string | null;
  normalizedEmail: string | null;
  /** `null` khi số đang nằm (chưa xác minh) ở tài khoản khác: không gỡ khỏi tài khoản đó khi chưa chứng minh sở hữu. */
  phone: string | null;
  normalizedPhone: string | null;
  passwordHash: string;
  displayName: string;
}

export interface EmailAddress {
  email: string;
  normalizedEmail: string;
}

export interface ProfileChanges {
  displayName?: string;
  /** Chỉ `null` (gỡ email). Gắn email mới đi qua `claimEmail` sau khi xác minh mã. */
  email?: null;
}

export type ProfileUpdateResult = 'UPDATED' | 'EMAIL_TAKEN';

/** Tài khoản nhân viên do quản trị tạo: email công ty do doanh nghiệp cấp nên coi là đã xác minh lúc tạo. */
export interface NewStaffAccount {
  email: string;
  normalizedEmail: string;
  phone: string | null;
  normalizedPhone: string | null;
  passwordHash: string;
  displayName: string;
  role: RoleCode;
  createdById: string;
  at: Date;
}

/** Port lưu trữ user. Bản Prisma dùng ở runtime; test dùng bản in-memory. User đã xóa mềm bị bỏ qua. */
/** Bộ lọc danh sách tài khoản cho quản trị (đã chuẩn hóa ở service). */
export interface AdminUserQuery {
  /** Tìm theo họ tên, email hoặc số điện thoại (không phân biệt hoa thường). */
  q?: string;
  status?: UserStatus;
  role?: RoleCode;
  page: number;
  pageSize: number;
}

export abstract class UsersRepository {
  /** Danh sách tài khoản (chưa xóa), mới nhất trước. */
  abstract listForAdmin(query: AdminUserQuery): Promise<{ items: UserAccount[]; total: number }>;
  /** Đổi trạng thái có điều kiện (chỉ khi đang ở `from`); false nếu trạng thái đã khác. */
  abstract setStatus(userId: string, from: UserStatus, to: UserStatus): Promise<boolean>;
  /** null nếu email hoặc số điện thoại đã được dùng. */
  abstract createStaffAccount(input: NewStaffAccount): Promise<UserAccount | null>;
  /** Thay toàn bộ role của tài khoản bằng một role, chỉ khi role hiện tại đúng như `expected` (chống ghi đè đồng thời). */
  abstract replaceRoles(userId: string, expected: readonly RoleCode[], next: RoleCode, assignedById: string): Promise<boolean>;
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
  /**
   * Kích hoạt tài khoản chờ xác minh số điện thoại, chỉ khi mật khẩu vẫn là `expectedPasswordHash`
   * (một câu UPDATE có điều kiện). `false` nếu tài khoản không còn chờ xác minh hoặc mật khẩu đã bị đổi.
   */
  abstract activatePendingPhoneMember(userId: string, at: Date, expectedPasswordHash: string): Promise<boolean>;
  /**
   * Tạo user PENDING_VERIFICATION với email + số điện thoại + profile + role MEMBER (chưa xác minh gì).
   * Trả `null` nếu email hoặc số đã thuộc tài khoản khác (kể cả khi hai request chạy đồng thời).
   */
  abstract createPendingEmailMember(input: EmailMemberInput): Promise<UserAccount | null>;
  /**
   * Ghi đè email, số, mật khẩu, tên của tài khoản còn chờ xác minh (chưa xác minh email lẫn số).
   * Trả `false` nếu tài khoản không còn chờ, hoặc email / số mới đã thuộc tài khoản khác.
   */
  abstract replacePendingMember(userId: string, input: EmailMemberInput): Promise<boolean>;
  /**
   * Kích hoạt tài khoản chờ xác minh bằng email: đặt `emailVerifiedAt` và ACTIVE, chỉ khi mật khẩu vẫn là
   * `expectedPasswordHash` (UPDATE có điều kiện). Không đụng tới `phoneVerifiedAt`.
   * Có `claim` (tài khoản chờ chưa giữ email): CHỈ gọi sau khi người đăng ký đã nhập đúng mã gửi tới email đó.
   * Trong một transaction: gỡ email khỏi tài khoản đang giữ nó ở trạng thái chưa xác minh, rồi gắn vào tài khoản này.
   * Trả `false` (không thay đổi gì) nếu không kích hoạt được hoặc email đã được xác minh ở tài khoản khác.
   */
  abstract activatePendingEmailMember(userId: string, at: Date, expectedPasswordHash: string, claim?: EmailAddress): Promise<boolean>;
  /**
   * Gắn email ĐÃ được chứng minh sở hữu (người dùng vừa nhập đúng mã gửi tới email đó) vào tài khoản, đánh dấu đã xác minh.
   * Nếu một tài khoản khác giữ email này ở trạng thái CHƯA xác minh (và còn định danh khác), email được gỡ khỏi tài khoản đó
   * trong cùng transaction. Trả `false` (không thay đổi gì) nếu email đã xác minh ở tài khoản khác hoặc không gỡ được.
   */
  abstract claimEmail(userId: string, address: EmailAddress, at: Date): Promise<boolean>;
  /**
   * Business Demo: kích hoạt tài khoản chờ vừa đăng ký (không OTP), chỉ khi mật khẩu chưa bị đăng ký đè. Đánh dấu
   * demoRegisteredAt; KHÔNG đánh dấu email / số đã xác minh.
   */
  abstract activateDemoMember(userId: string, at: Date, expectedPasswordHash: string): Promise<boolean>;
  /** Business Demo: ghi nhận hoàn thành một bước xác minh minh họa (chỉ lần đầu). */
  abstract completeDemoVerification(userId: string, step: DemoVerificationStep, at: Date): Promise<void>;
  /** Đánh dấu email của tài khoản đã xác minh, chỉ khi email hiện tại vẫn là `normalizedEmail`. */
  abstract markEmailVerified(userId: string, normalizedEmail: string, at: Date): Promise<boolean>;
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
