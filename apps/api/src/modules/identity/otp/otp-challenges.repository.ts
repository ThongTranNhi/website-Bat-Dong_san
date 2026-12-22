export type OtpPurpose = 'REGISTER' | 'LOGIN' | 'RESET_PASSWORD' | 'CHANGE_PHONE' | 'VERIFY_EMAIL';

/** Đích nhận mã: số điện thoại E.164 (SMS) hoặc email đã chuẩn hóa. Mỗi mã có đúng một đích. */
export type OtpTarget = { channel: 'SMS'; phone: string } | { channel: 'EMAIL'; email: string };

export interface OtpChallengeRecord {
  id: string;
  purpose: OtpPurpose;
  phone: string | null;
  email: string | null;
  userId: string | null;
  codeHash: string;
  expiresAt: Date;
  attempts: number;
  createdAt: Date;
}

export interface NewOtpChallenge {
  purpose: OtpPurpose;
  target: OtpTarget;
  userId: string | null;
  codeHash: string;
  expiresAt: Date;
  ipAddress: string | null;
  now: Date;
}

/** Port lưu mã OTP. Mỗi đích chỉ có tối đa một mã còn hiệu lực cho mỗi mục đích. */
export abstract class OtpChallengesRepository {
  /**
   * Tạo mã mới nếu đích chưa có mã nào tạo sau `cooldownSince` (mọi mục đích); `null` nếu đang trong thời gian chờ.
   * Kiểm tra và ghi nguyên tử theo đích: nhiều yêu cầu đồng thời (kể cả nhiều instance) chỉ tạo được một mã.
   * Mã cũ vẫn còn hiệu lực cho tới khi gửi thành công (`supersede`): gửi lỗi không làm người dùng mất mã đang có.
   */
  abstract create(input: NewOtpChallenge, cooldownSince: Date): Promise<string | null>;
  /**
   * Gửi mã `id` thành công: vô hiệu các mã cũ hơn cùng đích + mục đích + tài khoản (`userId`). Mã của tài khoản khác
   * không bị đụng: người khác yêu cầu mã tới cùng địa chỉ không làm mất mã của chủ tài khoản.
   */
  abstract supersede(id: string, input: NewOtpChallenge): Promise<void>;
  /** Mã không gửi được: vô hiệu (vẫn tính vào thời gian chờ và giới hạn, để không gọi nhà cung cấp liên tục khi họ lỗi). */
  abstract invalidate(id: string, now: Date): Promise<void>;
  /** Thời điểm tạo của các mã gửi tới đích này từ `since` (mọi mục đích), mới nhất trước. */
  abstract createdSince(target: OtpTarget, since: Date): Promise<Date[]>;
  /** Số mã đã tạo cho tài khoản `userId` từ `since` (mọi kênh, mọi mục đích). */
  abstract countForUserSince(userId: string, since: Date): Promise<number>;
  /** Số mã đã yêu cầu từ một IP từ `since` (mọi kênh, gồm cả mã giả). */
  abstract countForIpSince(ipAddress: string, since: Date): Promise<number>;
  /** Tài khoản nhận mã gần nhất (`userId` khác null) cho đích + mục đích từ `since`; `null` nếu không có. */
  abstract latestUserIdFor(target: OtpTarget, purpose: OtpPurpose, since: Date): Promise<string | null>;
  /** Mã còn dùng được (mới nhất): chưa dùng, chưa vô hiệu, chưa hết hạn; có `userId` thì chỉ mã gửi cho tài khoản đó. */
  abstract findActive(target: OtpTarget, purpose: OtpPurpose, now: Date, userId?: string): Promise<OtpChallengeRecord | null>;
  /**
   * Giữ một lượt nhập trước khi so mã: tăng `attempts` nguyên tử chỉ khi mã còn hiệu lực và `attempts < maxAttempts`.
   * `false` = hết lượt hoặc mã đã hết hiệu lực. Nhờ vậy nhiều request song song cũng không thử quá `maxAttempts` mã.
   */
  abstract claimAttempt(id: string, maxAttempts: number, now: Date): Promise<boolean>;
  /** Sau một lần nhập sai: đã dùng hết `maxAttempts` lượt thì vô hiệu mã. */
  abstract invalidateIfExhausted(id: string, maxAttempts: number, now: Date): Promise<void>;
  /** Đánh dấu đã dùng nếu mã còn hiệu lực; `false` nếu request khác đã dùng trước (chặn race). */
  abstract consume(id: string, now: Date): Promise<boolean>;
}
