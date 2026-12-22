'use client';

import { demoStepsDone } from '../auth/api';
import { useAuthOptions } from '../auth/auth-options';
import { useSession } from '../auth/session-context';
import { VerificationGate } from './demo-verification';

/**
 * Business Demo: chỉ mở trình đăng tin khi đã xong hai bước xác minh minh họa. Đây là lớp giao diện; backend vẫn từ
 * chối tạo / gửi tin (403 DEMO_VERIFICATION_REQUIRED) nên không thể bỏ qua bằng cách gọi API trực tiếp.
 */
export function PostingGate({ children }: { children: React.ReactNode }) {
  const { user } = useSession();
  const options = useAuthOptions();
  if (!user || !options) {
    return (
      <p className="py-12 text-center text-base text-slate-500" role="status">
        Đang tải…
      </p>
    );
  }
  if (options.demoMode && demoStepsDone(user) < 2) return <VerificationGate user={user} />;
  return <>{children}</>;
}
