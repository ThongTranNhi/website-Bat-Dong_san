export type OtpPurpose = 'REGISTER' | 'LOGIN' | 'RESET_PASSWORD' | 'CHANGE_PHONE';

export interface OtpChallengeRecord {
  id: string;
  purpose: OtpPurpose;
  phone: string;
  userId: string | null;
  codeHash: string;
  expiresAt: Date;
  attempts: number;
  createdAt: Date;
}

export interface NewOtpChallenge {
  purpose: OtpPurpose;
  phone: string;
  userId: string | null;
  codeHash: string;
  expiresAt: Date;
  ipAddress: string | null;
  now: Date;
}

/** Port lưu mã OTP. Mỗi số chỉ có tối đa một mã còn hiệu lực cho mỗi mục đích. */
export abstract class OtpChallengesRepository {
  /** Vô hiệu mã cũ cùng số + mục đích và tạo mã mới, trong một transaction. */
  abstract create(input: NewOtpChallenge): Promise<void>;
  /** Thời điểm tạo của các mã gửi tới số này từ `since` (mọi mục đích), mới nhất trước. */
  abstract createdSince(phone: string, since: Date): Promise<Date[]>;
  /** Mã còn dùng được: chưa dùng, chưa vô hiệu, chưa hết hạn. */
  abstract findActive(phone: string, purpose: OtpPurpose, now: Date): Promise<OtpChallengeRecord | null>;
  /** Tăng số lần sai (nguyên tử); đạt `maxAttempts` thì vô hiệu mã. */
  abstract recordFailedAttempt(id: string, maxAttempts: number, now: Date): Promise<void>;
  /** Đánh dấu đã dùng nếu mã còn hiệu lực; `false` nếu request khác đã dùng trước (chặn race). */
  abstract consume(id: string, now: Date): Promise<boolean>;
}
